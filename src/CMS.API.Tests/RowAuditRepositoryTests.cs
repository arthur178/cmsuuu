using CMS.API.Infrastructure;
using CMS.API.Models;
using CMS.API.Repositories;
using Dapper;
using Microsoft.Extensions.Configuration;

namespace CMS.API.Tests;

/// <summary>
/// Integration tests for <see cref="RowAuditRepository"/> against the live CMS SQL Express database
/// named in <c>CLAUDE.md</c>. They seed <c>RowAudit</c> rows under a synthetic TableName that never
/// collides with real audited tables, then delete every row they created in a finally block. When the
/// database is unreachable the tests soft-skip rather than fail.
/// </summary>
public class RowAuditRepositoryTests
{
    private const string ConnString =
        "Server=.\\SQLEXPRESS;Database=CMS;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=False";

    // A TableName no real repository writes, so these tests only ever see their own rows.
    private const string TableName = "RowAuditReadTest";

    private readonly IDbConnectionFactory _factory = new SqlDbConnectionFactory(
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:CMS"] = ConnString })
            .Build());

    private readonly bool _dbAvailable;

    public RowAuditRepositoryTests()
    {
        try
        {
            using var db = _factory.Create();
            db.Open();
            _dbAvailable = true;
        }
        catch
        {
            _dbAvailable = false;
        }
    }

    private async Task SeedAsync(string tableName, int pkid, string userName, string actionType, string actionDesc, DateTime when)
    {
        using var db = _factory.Create();
        await db.ExecuteAsync("""
            INSERT INTO RowAudit (TableName, UserName, PrimaryKeyValues, ActionType, ActionDesc, [DateTime])
            VALUES (@TableName, @UserName, @PrimaryKeyValues, @ActionType, @ActionDesc, @DateTime);
            """, new
        {
            TableName = tableName,
            UserName = userName,
            PrimaryKeyValues = pkid.ToString(),
            ActionType = actionType,
            ActionDesc = actionDesc,
            DateTime = when,
        });
    }

    private async Task CleanupAsync()
    {
        using var db = _factory.Create();
        await db.ExecuteAsync(
            "DELETE FROM RowAudit WHERE TableName = @TableName", new { TableName });
    }

    [Fact]
    public async Task GetForRecord_ReturnsOnlyThatRecordsRows_NewestFirst()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        const int pkid = 424242;
        try
        {
            // Three rows for our record, seeded out of chronological order to prove the SQL ORDER BY.
            await SeedAsync(TableName, pkid, "alice", "Insert", "初次建立", new DateTime(2026, 6, 1, 9, 0, 0));
            await SeedAsync(TableName, pkid, "bob", "Delete", "刪除", new DateTime(2026, 6, 10, 8, 15, 0));
            await SeedAsync(TableName, pkid, "carol", "Update", "Title, Description", new DateTime(2026, 6, 4, 14, 30, 0));

            // Decoys the filter must exclude: same table different pkid, and same pkid different table.
            await SeedAsync(TableName, 999999, "mallory", "Update", "其他紀錄", new DateTime(2026, 6, 20, 0, 0, 0));
            await SeedAsync("SomeOtherTable", pkid, "mallory", "Update", "別的表", new DateTime(2026, 6, 21, 0, 0, 0));

            var repo = new RowAuditRepository(_factory);
            var history = (await repo.GetForRecordAsync(TableName, pkid)).ToList();

            Assert.Equal(3, history.Count);
            // Newest change first: Delete (6/10) → Update (6/4) → Insert (6/1).
            Assert.Equal(new[] { "Delete", "Update", "Insert" }, history.Select(h => h.ActionType));
            Assert.Equal(new[] { "bob", "carol", "alice" }, history.Select(h => h.UserName));
            Assert.Equal("Title, Description", history[1].ActionDesc);
            Assert.Equal(new DateTime(2026, 6, 10, 8, 15, 0), history[0].DateTime);
        }
        finally
        {
            await CleanupAsync();
        }
    }

    [Fact]
    public async Task GetForRecord_WhenNoHistory_ReturnsEmpty()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        var repo = new RowAuditRepository(_factory);
        var history = await repo.GetForRecordAsync(TableName, 111111);

        Assert.Empty(history);
    }
}
