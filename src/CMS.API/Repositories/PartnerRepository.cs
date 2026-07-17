using System.Data;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class PartnerRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit) : IPartnerRepository
{
    /// <summary>Scalar snapshot of a Partner row for auditing (first string column = Name).</summary>
    private sealed class PartnerAudit
    {
        public short Pkid { get; set; }
        public string Name { get; set; } = string.Empty;
        public string AppKey { get; set; } = string.Empty;
        public string NameOnPartnerMenu { get; set; } = string.Empty;
        public string NameOnCourseDetailPage { get; set; } = string.Empty;
        public int DisplayOrder { get; set; }
        public string? ImageFilename { get; set; }
    }

    private const string AuditSelect = """
        SELECT pkid AS Pkid, Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage,
               DisplayOrder, ImageFilename
        FROM   Partner WHERE pkid = @Pkid
        """;

    private static Task<PartnerAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, short pkid) =>
        db.QuerySingleOrDefaultAsync<PartnerAudit>(AuditSelect, new { Pkid = pkid }, tx);

    private const string SelectList = """
        SELECT  p.pkid                    AS Pkid,
                p.Name                    AS Name,
                p.AppKey                  AS AppKey,
                p.NameOnPartnerMenu       AS NameOnPartnerMenu,
                p.NameOnCourseDetailPage  AS NameOnCourseDetailPage,
                p.DisplayOrder            AS DisplayOrder,
                p.ImageFilename           AS ImageFilename,
                (SELECT COUNT(1) FROM Course             c   WHERE c.Partner_pkid         = p.pkid) AS CourseCount,
                (SELECT COUNT(1) FROM Certification      ct  WHERE ct.Partner_pkid        = p.pkid) AS CertificationCount,
                (SELECT COUNT(1) FROM PartnerCourseGroup pcg WHERE pcg.Partner_pkid       = p.pkid) AS CourseGroupCount,
                (SELECT COUNT(1) FROM Promotion2         p2  WHERE p2.RelatedPartner_pkid = p.pkid) AS PromotionCount,
                (SELECT COUNT(1) FROM Seminar            s   WHERE s.Partner_pkid         = p.pkid) AS SeminarCount
        FROM    Partner p
        """;

    public async Task<IEnumerable<Partner>> GetAllAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<Partner>($"{SelectList} ORDER BY p.DisplayOrder, p.Name");
    }

    public async Task<IEnumerable<Partner>> QueryAsync(PartnerQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            where.Add("""
                (p.Name LIKE @Keyword
                 OR p.AppKey LIKE @Keyword
                 OR p.NameOnPartnerMenu LIKE @Keyword
                 OR p.NameOnCourseDetailPage LIKE @Keyword)
                """);
            p.Add("Keyword", $"%{query.Keyword.Trim()}%");
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + " ORDER BY p.DisplayOrder, p.Name";

        using var db = connectionFactory.Create();
        return await db.QueryAsync<Partner>(sql, p);
    }

    public async Task<Partner?> GetByPkidAsync(short pkid)
    {
        using var db = connectionFactory.Create();
        return await db.QuerySingleOrDefaultAsync<Partner>(
            $"{SelectList} WHERE p.pkid = @Pkid", new { Pkid = pkid });
    }

    public async Task<short> CreateAsync(PartnerRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var pkid = await db.ExecuteScalarAsync<short>("""
            INSERT INTO Partner (Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage, DisplayOrder, ImageFilename)
            VALUES (@Name, @AppKey, @NameOnPartnerMenu, @NameOnCourseDetailPage, @DisplayOrder, @ImageFilename);
            SELECT CAST(SCOPE_IDENTITY() AS smallint);
            """, request, tx);

        var created = await LoadAuditAsync(db, tx, pkid);
        await audit.LogInsertAsync("Partner", created!, db, tx);

        tx.Commit();
        return pkid;
    }

    public async Task<bool> UpdateAsync(PartnerRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var before = await LoadAuditAsync(db, tx, request.Pkid);
        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync("""
            UPDATE Partner
            SET    Name                   = @Name,
                   AppKey                 = @AppKey,
                   NameOnPartnerMenu      = @NameOnPartnerMenu,
                   NameOnCourseDetailPage = @NameOnCourseDetailPage,
                   DisplayOrder           = @DisplayOrder,
                   ImageFilename          = @ImageFilename
            WHERE  pkid = @Pkid
            """, request, tx);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("Partner", before, after!, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(short pkid)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var before = await LoadAuditAsync(db, tx, pkid);
        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync("DELETE FROM Partner WHERE pkid = @Pkid", new { Pkid = pkid }, tx);
        await audit.LogDeleteAsync("Partner", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> IsInUseAsync(short pkid)
    {
        using var db = connectionFactory.Create();

        // Seminar.Partner_pkid carries no FK constraint, so the DB would allow the delete and
        // orphan those rows. It is checked here for exactly that reason.
        return await db.ExecuteScalarAsync<int>("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM Course             WHERE Partner_pkid        = @Pkid)
                          OR EXISTS (SELECT 1 FROM Certification      WHERE Partner_pkid        = @Pkid)
                          OR EXISTS (SELECT 1 FROM PartnerCourseGroup WHERE Partner_pkid        = @Pkid)
                          OR EXISTS (SELECT 1 FROM Promotion2         WHERE RelatedPartner_pkid = @Pkid)
                          OR EXISTS (SELECT 1 FROM Seminar            WHERE Partner_pkid        = @Pkid)
                        THEN 1 ELSE 0 END
            """, new { Pkid = pkid }) == 1;
    }
}
