using System.Data;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class FeaturedPromoItemRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit)
    : IFeaturedPromoItemRepository
{
    /// <summary>Scalar snapshot of a FeaturedPromoItem row for auditing (first string column = Topic).</summary>
    private sealed class FeaturedPromoItemAudit
    {
        public int Pkid { get; set; }
        public DateOnly ScheduleOn { get; set; }
        public short TrainingCenterPkid { get; set; }
        public byte Slot { get; set; }
        public int PromotionPkid { get; set; }
        public string Topic { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
    }

    private const string AuditSelect = """
        SELECT pkid                AS Pkid,
               ScheduleOn          AS ScheduleOn,
               TrainingCenter_pkid AS TrainingCenterPkid,
               Slot                AS Slot,
               Promotion_pkid      AS PromotionPkid,
               Topic               AS Topic,
               Description         AS Description
        FROM   FeaturedPromoItem WHERE pkid = @Pkid
        """;

    private static Task<FeaturedPromoItemAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, int pkid) =>
        db.QuerySingleOrDefaultAsync<FeaturedPromoItemAudit>(AuditSelect, new { Pkid = pkid }, tx);

    private const string SelectList = """
        SELECT  f.pkid                  AS Pkid,
                f.ScheduleOn            AS ScheduleOn,
                f.TrainingCenter_pkid   AS TrainingCenterPkid,
                f.Slot                  AS Slot,
                f.Promotion_pkid        AS PromotionPkid,
                f.Topic                 AS Topic,
                f.Description           AS Description,
                pr.pkid                 AS Pkid, pr.PromoCode,
                tc.pkid                 AS Pkid, tc.Name
        FROM        FeaturedPromoItem f
        JOIN        Promotion2        pr ON pr.pkid = f.Promotion_pkid
        JOIN        TrainingCenter    tc ON tc.pkid = f.TrainingCenter_pkid
        """;

    // Grid order: earliest day first, then slot 1..3 within the day.
    private const string OrderBy = " ORDER BY f.ScheduleOn, f.Slot";

    private static FeaturedPromoItem Map(FeaturedPromoItem item, PromotionRef promotion, TrainingCenterRef center)
    {
        item.Promotion = promotion;
        item.TrainingCenter = center;
        return item;
    }

    private async Task<IEnumerable<FeaturedPromoItem>> QueryItemsAsync(string sql, object? param = null)
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<FeaturedPromoItem, PromotionRef, TrainingCenterRef, FeaturedPromoItem>(
            sql, Map, param, splitOn: "Pkid,Pkid");
    }

    public Task<IEnumerable<FeaturedPromoItem>> GetAllAsync()
        => QueryItemsAsync(SelectList + OrderBy);

    public async Task<IEnumerable<FeaturedPromoItem>> QueryAsync(FeaturedPromoItemQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (query.TrainingCenterPkid.HasValue)
        {
            where.Add("f.TrainingCenter_pkid = @TrainingCenterPkid");
            p.Add("TrainingCenterPkid", query.TrainingCenterPkid.Value);
        }

        if (query.WeekStart.HasValue)
        {
            // One-week span: the given Monday through the following Sunday (7 days).
            where.Add("f.ScheduleOn >= @WeekStart AND f.ScheduleOn <= @WeekEnd");
            p.Add("WeekStart", query.WeekStart.Value);
            p.Add("WeekEnd", query.WeekStart.Value.AddDays(6));
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + OrderBy;

        return await QueryItemsAsync(sql, p);
    }

    public async Task<FeaturedPromoItem?> GetByPkidAsync(int pkid)
    {
        var items = await QueryItemsAsync($"{SelectList} WHERE f.pkid = @Pkid", new { Pkid = pkid });
        return items.SingleOrDefault();
    }

    public async Task<int> CreateAsync(FeaturedPromoItemRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var pkid = await db.ExecuteScalarAsync<int>("""
            INSERT INTO FeaturedPromoItem
                (ScheduleOn, TrainingCenter_pkid, Slot, Promotion_pkid, Topic, Description)
            VALUES
                (@ScheduleOn, @TrainingCenterPkid, @Slot, @PromotionPkid, @Topic, @Description);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, request, tx);

        var created = await LoadAuditAsync(db, tx, pkid);
        await audit.LogInsertAsync("FeaturedPromoItem", created!, db, tx);

        tx.Commit();
        return pkid;
    }

    public async Task<bool> UpdateAsync(FeaturedPromoItemRequest request)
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
            UPDATE FeaturedPromoItem
            SET    ScheduleOn          = @ScheduleOn,
                   TrainingCenter_pkid = @TrainingCenterPkid,
                   Slot                = @Slot,
                   Promotion_pkid      = @PromotionPkid,
                   Topic               = @Topic,
                   Description         = @Description
            WHERE  pkid = @Pkid
            """, request, tx);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("FeaturedPromoItem", before, after!, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> DeleteAsync(int pkid)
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

        await db.ExecuteAsync("DELETE FROM FeaturedPromoItem WHERE pkid = @Pkid", new { Pkid = pkid }, tx);
        await audit.LogDeleteAsync("FeaturedPromoItem", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> SlotTakenAsync(DateOnly scheduleOn, short trainingCenterPkid, byte slot, int excludePkid = 0)
    {
        using var db = connectionFactory.Create();
        return await db.ExecuteScalarAsync<int>("""
            SELECT CASE WHEN EXISTS (
                SELECT 1 FROM FeaturedPromoItem
                WHERE  ScheduleOn = @ScheduleOn
                  AND  TrainingCenter_pkid = @TrainingCenterPkid
                  AND  Slot = @Slot
                  AND  pkid <> @ExcludePkid
            ) THEN 1 ELSE 0 END
            """, new { ScheduleOn = scheduleOn, TrainingCenterPkid = trainingCenterPkid, Slot = slot, ExcludePkid = excludePkid }) == 1;
    }

    private sealed class SlotPosition
    {
        public DateOnly ScheduleOn { get; set; }
        public short TrainingCenterPkid { get; set; }
        public byte Slot { get; set; }
    }

    public async Task<MoveSlotResult> MoveSlotAsync(int pkid, int delta)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var current = await db.QuerySingleOrDefaultAsync<SlotPosition>("""
            SELECT ScheduleOn, TrainingCenter_pkid AS TrainingCenterPkid, Slot
            FROM   FeaturedPromoItem
            WHERE  pkid = @Pkid
            """, new { Pkid = pkid }, tx);

        if (current is null)
        {
            tx.Rollback();
            return MoveSlotResult.NotFound;
        }

        var target = current.Slot + delta;
        if (target < 1 || target > 3)
        {
            tx.Rollback();
            return MoveSlotResult.OutOfRange;
        }

        var siblingPkid = await db.ExecuteScalarAsync<int?>("""
            SELECT pkid FROM FeaturedPromoItem
            WHERE  ScheduleOn = @ScheduleOn AND TrainingCenter_pkid = @TrainingCenterPkid AND Slot = @Slot
            """, new { current.ScheduleOn, current.TrainingCenterPkid, Slot = (byte)target }, tx);

        if (siblingPkid.HasValue)
        {
            // Swap. Stage the moving row to slot 0 first — the (day, centre, slot) UNIQUE index would
            // otherwise reject the intermediate state where both rows briefly claim the target slot.
            await db.ExecuteAsync("UPDATE FeaturedPromoItem SET Slot = 0 WHERE pkid = @Pkid",
                new { Pkid = pkid }, tx);
            await db.ExecuteAsync("UPDATE FeaturedPromoItem SET Slot = @Slot WHERE pkid = @Pkid",
                new { Slot = current.Slot, Pkid = siblingPkid.Value }, tx);
            await db.ExecuteAsync("UPDATE FeaturedPromoItem SET Slot = @Slot WHERE pkid = @Pkid",
                new { Slot = (byte)target, Pkid = pkid }, tx);
        }
        else
        {
            await db.ExecuteAsync("UPDATE FeaturedPromoItem SET Slot = @Slot WHERE pkid = @Pkid",
                new { Slot = (byte)target, Pkid = pkid }, tx);
        }

        tx.Commit();
        return MoveSlotResult.Moved;
    }
}
