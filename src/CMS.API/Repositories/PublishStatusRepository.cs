using System.Data;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class PublishStatusRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit)
    : IPublishStatusRepository
{
    /// <summary>Scalar snapshot of a PublishStatus row for auditing (first string column = Description).</summary>
    private sealed class PublishStatusAudit
    {
        public byte Pkid { get; set; }
        public string Description { get; set; } = string.Empty;
        public bool IsDraft { get; set; }
        public bool IsPublished { get; set; }
        public bool IsDiscontinued { get; set; }
    }

    private const string AuditSelect = """
        SELECT pkid AS Pkid, Description, IsDraft, IsPublished, IsDiscontinued
        FROM   PublishStatus WHERE pkid = @Pkid
        """;

    private static Task<PublishStatusAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, byte pkid) =>
        db.QuerySingleOrDefaultAsync<PublishStatusAudit>(AuditSelect, new { Pkid = pkid }, tx);

    private const string SelectList = """
        SELECT  s.pkid             AS Pkid,
                s.Description      AS Description,
                s.IsDraft          AS IsDraft,
                s.IsPublished      AS IsPublished,
                s.IsDiscontinued   AS IsDiscontinued,
                (SELECT COUNT(1) FROM Course     c  WHERE c.PublishStatus_pkid  = s.pkid) AS CourseCount,
                (SELECT COUNT(1) FROM Promotion2 p2 WHERE p2.PublishStatus_pkid = s.pkid) AS PromotionCount
        FROM    PublishStatus s
        """;

    public async Task<IEnumerable<PublishStatus>> GetAllAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<PublishStatus>($"{SelectList} ORDER BY s.pkid");
    }

    public async Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            where.Add("s.Description LIKE @Keyword");
            p.Add("Keyword", $"%{query.Keyword.Trim()}%");
        }

        if (query.IsDraft.HasValue)
        {
            where.Add("s.IsDraft = @IsDraft");
            p.Add("IsDraft", query.IsDraft.Value);
        }

        if (query.IsPublished.HasValue)
        {
            where.Add("s.IsPublished = @IsPublished");
            p.Add("IsPublished", query.IsPublished.Value);
        }

        if (query.IsDiscontinued.HasValue)
        {
            where.Add("s.IsDiscontinued = @IsDiscontinued");
            p.Add("IsDiscontinued", query.IsDiscontinued.Value);
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + " ORDER BY s.pkid";

        using var db = connectionFactory.Create();
        return await db.QueryAsync<PublishStatus>(sql, p);
    }

    public async Task<PublishStatus?> GetByPkidAsync(byte pkid)
    {
        using var db = connectionFactory.Create();
        return await db.QuerySingleOrDefaultAsync<PublishStatus>(
            $"{SelectList} WHERE s.pkid = @Pkid", new { Pkid = pkid });
    }

    public async Task<byte> CreateAsync(PublishStatusRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        // pkid is a writable column here — no IDENTITY, so no SCOPE_IDENTITY() to read back.
        await db.ExecuteAsync("""
            INSERT INTO PublishStatus (pkid, Description, IsDraft, IsPublished, IsDiscontinued)
            VALUES (@Pkid, @Description, @IsDraft, @IsPublished, @IsDiscontinued);
            """, request, tx);

        var created = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogInsertAsync("PublishStatus", created!, db, tx);

        tx.Commit();
        return request.Pkid;
    }

    public async Task<bool> UpdateAsync(PublishStatusRequest request)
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

        // pkid is the natural key referenced by Course and Promotion2, so it is not updatable.
        await db.ExecuteAsync("""
            UPDATE PublishStatus
            SET    Description    = @Description,
                   IsDraft        = @IsDraft,
                   IsPublished    = @IsPublished,
                   IsDiscontinued = @IsDiscontinued
            WHERE  pkid = @Pkid
            """, request, tx);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("PublishStatus", before, after!, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(byte pkid)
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

        await db.ExecuteAsync("DELETE FROM PublishStatus WHERE pkid = @Pkid", new { Pkid = pkid }, tx);
        await audit.LogDeleteAsync("PublishStatus", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> PkidExistsAsync(byte pkid)
    {
        using var db = connectionFactory.Create();
        return await db.ExecuteScalarAsync<int>(
            "SELECT COUNT(1) FROM PublishStatus WHERE pkid = @Pkid", new { Pkid = pkid }) > 0;
    }

    public async Task<bool> IsInUseAsync(byte pkid)
    {
        using var db = connectionFactory.Create();
        return await db.ExecuteScalarAsync<int>("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM Course     WHERE PublishStatus_pkid = @Pkid)
                          OR EXISTS (SELECT 1 FROM Promotion2 WHERE PublishStatus_pkid = @Pkid)
                        THEN 1 ELSE 0 END
            """, new { Pkid = pkid }) == 1;
    }
}
