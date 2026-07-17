using System.Security.Claims;
using CMS.API.Infrastructure;
using CMS.API.Models;
using CMS.API.Repositories;
using Dapper;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Moq;

namespace CMS.API.Tests;

/// <summary>
/// Proves that <see cref="CourseGroupRepository"/> (a representative retrofitted CRUD repository)
/// writes the correct <c>RowAudit</c> row for each write path, and none when the change fails.
///
/// These are integration tests: they run against the live CMS SQL Express database named in
/// <c>CLAUDE.md</c>. Every row they create — the CourseGroup and its audit rows — is cleaned up in a
/// finally block. When the database is unreachable the tests skip rather than fail.
/// </summary>
public class CourseGroupRepositoryAuditTests
{
    private const string ConnString =
        "Server=.\\SQLEXPRESS;Database=CMS;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=False";

    private const string TableName = "CourseGroup";
    private const string TestUser = "審核測試員 audit-test";

    private readonly IDbConnectionFactory _factory = new SqlDbConnectionFactory(
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:CMS"] = ConnString })
            .Build());

    private readonly bool _dbAvailable;

    public CourseGroupRepositoryAuditTests()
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

    /// <summary>A repository whose audit writer stamps rows with <see cref="TestUser"/>.</summary>
    private CourseGroupRepository CreateRepository()
    {
        var principal = new ClaimsPrincipal(
            new ClaimsIdentity(new[] { new Claim("UserName", TestUser) }, "TestAuth"));
        var accessor = new Mock<IHttpContextAccessor>();
        accessor.Setup(a => a.HttpContext).Returns(new DefaultHttpContext { User = principal });

        var writer = new RowAuditWriter(_factory, accessor.Object);
        return new CourseGroupRepository(_factory, writer);
    }

    private async Task<List<RowAudit>> AuditRowsForAsync(int pkid)
    {
        using var db = _factory.Create();
        var rows = await db.QueryAsync<RowAudit>("""
            SELECT pkid AS Pkid, TableName, UserName, PrimaryKeyValues, ActionType, ActionDesc, [DateTime]
            FROM   RowAudit
            WHERE  TableName = @TableName AND PrimaryKeyValues = @Pkid
            ORDER BY pkid
            """, new { TableName, Pkid = pkid.ToString() });
        return rows.ToList();
    }

    /// <summary>Removes the audit rows and the CourseGroup row created by a test.</summary>
    private async Task CleanupAsync(int pkid)
    {
        using var db = _factory.Create();
        await db.ExecuteAsync(
            "DELETE FROM RowAudit WHERE TableName = @TableName AND PrimaryKeyValues = @Pkid",
            new { TableName, Pkid = pkid.ToString() });
        await db.ExecuteAsync("DELETE FROM CourseGroup WHERE pkid = @Pkid", new { Pkid = (short)pkid });
    }

    [Fact]
    public async Task Create_WritesInsertAuditRow_WithFirstStringColumn()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        var repo = CreateRepository();
        short pkid = 0;
        try
        {
            pkid = await repo.CreateAsync(new CourseGroupRequest { Description = "稽核測試群組 A" });

            var audits = await AuditRowsForAsync(pkid);
            var row = Assert.Single(audits);
            Assert.Equal(TableName, row.TableName);
            Assert.Equal("Insert", row.ActionType);
            Assert.Equal(pkid.ToString(), row.PrimaryKeyValues);
            Assert.Equal(TestUser, row.UserName);
            // ActionDesc for an insert is the row's first string column — Description.
            Assert.Equal("稽核測試群組 A", row.ActionDesc);
        }
        finally
        {
            if (pkid != 0) await CleanupAsync(pkid);
        }
    }

    [Fact]
    public async Task Update_WritesUpdateAuditRow_ListingExactlyTheChangedColumns()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        var repo = CreateRepository();
        short pkid = 0;
        try
        {
            pkid = await repo.CreateAsync(new CourseGroupRequest { Description = "稽核測試群組 B" });

            var ok = await repo.UpdateAsync(new CourseGroupRequest { Pkid = pkid, Description = "稽核測試群組 B（已更新）" });
            Assert.True(ok);

            var update = Assert.Single(await AuditRowsForAsync(pkid), a => a.ActionType == "Update");
            // Description is the only column that changed; nothing else may be listed.
            Assert.Equal("Description", update.ActionDesc);
            Assert.Equal(pkid.ToString(), update.PrimaryKeyValues);
            Assert.Equal(TestUser, update.UserName);
        }
        finally
        {
            if (pkid != 0) await CleanupAsync(pkid);
        }
    }

    [Fact]
    public async Task Delete_WritesDeleteAuditRow_WithFirstStringColumn()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        var repo = CreateRepository();
        short pkid = 0;
        try
        {
            pkid = await repo.CreateAsync(new CourseGroupRequest { Description = "稽核測試群組 C" });

            var ok = await repo.DeleteAsync(pkid);
            Assert.True(ok);

            var delete = Assert.Single(await AuditRowsForAsync(pkid), a => a.ActionType == "Delete");
            Assert.Equal("稽核測試群組 C", delete.ActionDesc);
            Assert.Equal(pkid.ToString(), delete.PrimaryKeyValues);

            // The CourseGroup row itself is gone; only the audit rows remain to be cleaned up.
            using var db = _factory.Create();
            var stillThere = await db.ExecuteScalarAsync<int>(
                "SELECT COUNT(1) FROM CourseGroup WHERE pkid = @Pkid", new { Pkid = pkid });
            Assert.Equal(0, stillThere);
        }
        finally
        {
            if (pkid != 0) await CleanupAsync(pkid);
        }
    }

    [Fact]
    public async Task FailedChange_OnMissingRow_WritesNoAuditRow()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        var repo = CreateRepository();

        // A pkid guaranteed not to exist: one past the current maximum.
        short phantom;
        using (var db = _factory.Create())
        {
            var max = await db.ExecuteScalarAsync<short?>("SELECT MAX(pkid) FROM CourseGroup") ?? (short)0;
            phantom = (short)(max + 1000);
        }

        try
        {
            var updated = await repo.UpdateAsync(new CourseGroupRequest { Pkid = phantom, Description = "不存在" });
            var deleted = await repo.DeleteAsync(phantom);

            Assert.False(updated);
            Assert.False(deleted);
            // A change that never happened must leave no audit trail.
            Assert.Empty(await AuditRowsForAsync(phantom));
        }
        finally
        {
            await CleanupAsync(phantom);
        }
    }
}
