using System.Data;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class CourseGroupRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit)
    : ICourseGroupRepository
{
    /// <summary>Scalar snapshot of a CourseGroup row for auditing (first string column = Description).</summary>
    private sealed class CourseGroupAudit
    {
        public short Pkid { get; set; }
        public string Description { get; set; } = string.Empty;
    }

    private const string AuditSelect =
        "SELECT pkid AS Pkid, Description FROM CourseGroup WHERE pkid = @Pkid";

    private static Task<CourseGroupAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, short pkid) =>
        db.QuerySingleOrDefaultAsync<CourseGroupAudit>(AuditSelect, new { Pkid = pkid }, tx);

    private const string SelectList = """
        SELECT  g.pkid          AS Pkid,
                g.Description   AS Description,
                (SELECT COUNT(1) FROM Course             c   WHERE c.CourseGroup_pkid   = g.pkid) AS CourseCount,
                (SELECT COUNT(1) FROM PartnerCourseGroup pcg WHERE pcg.CourseGroup_pkid = g.pkid) AS PartnerCourseGroupCount
        FROM    CourseGroup g
        """;

    public async Task<IEnumerable<CourseGroup>> GetAllAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<CourseGroup>($"{SelectList} ORDER BY g.pkid");
    }

    public async Task<IEnumerable<CourseGroup>> QueryAsync(CourseGroupQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            where.Add("g.Description LIKE @Keyword");
            p.Add("Keyword", $"%{query.Keyword.Trim()}%");
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + " ORDER BY g.pkid";

        using var db = connectionFactory.Create();
        return await db.QueryAsync<CourseGroup>(sql, p);
    }

    public async Task<CourseGroup?> GetByPkidAsync(short pkid)
    {
        using var db = connectionFactory.Create();
        return await db.QuerySingleOrDefaultAsync<CourseGroup>(
            $"{SelectList} WHERE g.pkid = @Pkid", new { Pkid = pkid });
    }

    public async Task<short> CreateAsync(CourseGroupRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var pkid = await db.ExecuteScalarAsync<short>("""
            INSERT INTO CourseGroup (Description) VALUES (@Description);
            SELECT CAST(SCOPE_IDENTITY() AS smallint);
            """, request, tx);

        var created = await LoadAuditAsync(db, tx, pkid);
        await audit.LogInsertAsync("CourseGroup", created!, db, tx);

        tx.Commit();
        return pkid;
    }

    public async Task<bool> UpdateAsync(CourseGroupRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        // Load the "before" first so the audit's changed-column list is accurate; a missing row is
        // the not-found case and leaves no audit behind.
        var before = await LoadAuditAsync(db, tx, request.Pkid);
        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync(
            "UPDATE CourseGroup SET Description = @Description WHERE pkid = @Pkid", request, tx);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("CourseGroup", before, after!, db, tx);

        tx.Commit();
        return true;
    }

    /// <summary>
    /// Destructive if the group is still in use — FK_Course_CourseGroup cascades. Callers must gate
    /// this behind <see cref="IsInUseAsync"/>; PublishStatusesController-style ordering is not
    /// optional here.
    /// </summary>
    public async Task<bool> DeleteAsync(short pkid)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        // Load the row first so the delete audit can record its first string column.
        var before = await LoadAuditAsync(db, tx, pkid);
        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync("DELETE FROM CourseGroup WHERE pkid = @Pkid", new { Pkid = pkid }, tx);
        await audit.LogDeleteAsync("CourseGroup", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> IsInUseAsync(short pkid)
    {
        using var db = connectionFactory.Create();

        return await db.ExecuteScalarAsync<int>("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM Course             WHERE CourseGroup_pkid = @Pkid)
                          OR EXISTS (SELECT 1 FROM PartnerCourseGroup WHERE CourseGroup_pkid = @Pkid)
                        THEN 1 ELSE 0 END
            """, new { Pkid = pkid }) == 1;
    }
}
