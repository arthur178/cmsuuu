using CMS.API.Infrastructure;
using CMS.API.Repositories;
using Dapper;
using Microsoft.Extensions.Configuration;
using Moq;

namespace CMS.API.Tests;

/// <summary>
/// Integration test for <see cref="CourseRepository.GetByPkidAsync"/> against the live CMS SQL
/// Express database named in <c>CLAUDE.md</c>. Read-only — it asserts the buyer sheet's partner
/// field is hydrated and creates no rows to clean up. Skips when the database is unreachable.
/// </summary>
public class CourseRepositoryTests
{
    private const string ConnString =
        "Server=.\\SQLEXPRESS;Database=CMS;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=False";

    private readonly IDbConnectionFactory _factory = new SqlDbConnectionFactory(
        new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:CMS"] = ConnString })
            .Build());

    private readonly bool _dbAvailable;

    public CourseRepositoryTests()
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

    /// <summary>Reads never touch the audit writer, so a loose mock is enough.</summary>
    private CourseRepository CreateRepository() => new(_factory, new Mock<IRowAuditWriter>().Object);

    private sealed class Target
    {
        public int CoursePkid { get; set; }
        public string Expected { get; set; } = string.Empty;
    }

    [Fact]
    public async Task GetByPkid_HydratesPartnerNameOnCourseDetailPage()
    {
        if (!_dbAvailable) return; // Soft-skip when the CMS SQL Express database is not reachable.

        // Find a real course whose partner has a non-empty customer-facing name. A non-empty
        // expected value proves the column is actually selected, not defaulting to "".
        Target? target;
        using (var db = _factory.Create())
        {
            target = await db.QuerySingleOrDefaultAsync<Target>("""
                SELECT TOP 1 c.pkid AS CoursePkid, p.NameOnCourseDetailPage AS Expected
                FROM   Course  c
                JOIN   Partner p ON p.pkid = c.Partner_pkid
                WHERE  p.NameOnCourseDetailPage <> ''
                ORDER BY c.pkid
                """);
        }

        if (target is null) return; // No partner has a public name set — nothing to assert against.

        var repo = CreateRepository();
        var course = await repo.GetByPkidAsync(target.CoursePkid);

        Assert.NotNull(course);
        Assert.NotNull(course!.Partner);
        Assert.Equal(target.Expected, course.Partner!.NameOnCourseDetailPage);
    }
}
