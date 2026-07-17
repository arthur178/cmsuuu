using System.Data;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AppRoleRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit) : IAppRoleRepository
{
    /// <summary>Scalar snapshot of an AppRole row for auditing (first string column = RoleId).</summary>
    private sealed class AppRoleAudit
    {
        public int Pkid { get; set; }
        public string RoleId { get; set; } = string.Empty;
        public string RoleName { get; set; } = string.Empty;
        public int PermissionLevel { get; set; }
        public string? Description { get; set; }
    }

    private const string AuditSelect =
        "SELECT pkid AS Pkid, RoleId, RoleName, PermissionLevel, Description FROM AppRole WHERE pkid = @Pkid";

    private static Task<AppRoleAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, int pkid) =>
        db.QuerySingleOrDefaultAsync<AppRoleAudit>(AuditSelect, new { Pkid = pkid }, tx);

    private const string SelectList = """
        SELECT  r.pkid              AS Pkid,
                r.RoleId            AS RoleId,
                r.RoleName          AS RoleName,
                r.PermissionLevel   AS PermissionLevel,
                r.Description       AS Description,
                (SELECT COUNT(1) FROM AppUserRole ur WHERE ur.RoleId = r.RoleId) AS UserCount
        FROM    AppRole r
        """;

    public async Task<IEnumerable<AppRole>> GetAllAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<AppRole>($"{SelectList} ORDER BY r.PermissionLevel, r.RoleId");
    }

    public async Task<IEnumerable<AppRole>> QueryAsync(AppRoleQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            where.Add("(r.RoleId LIKE @Keyword OR r.RoleName LIKE @Keyword OR r.Description LIKE @Keyword)");
            p.Add("Keyword", $"%{query.Keyword.Trim()}%");
        }

        if (query.PermissionLevelFrom.HasValue)
        {
            where.Add("r.PermissionLevel >= @PermissionLevelFrom");
            p.Add("PermissionLevelFrom", query.PermissionLevelFrom.Value);
        }

        if (query.PermissionLevelTo.HasValue)
        {
            where.Add("r.PermissionLevel <= @PermissionLevelTo");
            p.Add("PermissionLevelTo", query.PermissionLevelTo.Value);
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + " ORDER BY r.PermissionLevel, r.RoleId";

        using var db = connectionFactory.Create();
        return await db.QueryAsync<AppRole>(sql, p);
    }

    public async Task<AppRole?> GetByPkidAsync(int pkid)
    {
        using var db = connectionFactory.Create();

        var role = await db.QuerySingleOrDefaultAsync<AppRole>(
            $"{SelectList} WHERE r.pkid = @Pkid", new { Pkid = pkid });

        if (role is null) return null;

        // n-n: separate query on the same connection.
        var users = await db.QueryAsync<AppUser>("""
            SELECT  u.pkid                  AS Pkid,
                    u.UserId                AS UserId,
                    u.UserName              AS UserName,
                    u.IsActive              AS IsActive,
                    u.PasswordUpdatedTime   AS PasswordUpdatedTime
            FROM    AppUserRole ur
            JOIN    AppUser u ON u.UserId = ur.UserId
            WHERE   ur.RoleId = @RoleId
            ORDER BY u.UserName
            """, new { role.RoleId });

        role.Users = users.ToList();
        return role;
    }

    public async Task<int> CreateAsync(AppRoleRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var pkid = await db.ExecuteScalarAsync<int>("""
            INSERT INTO AppRole (RoleId, RoleName, PermissionLevel, Description)
            VALUES (@RoleId, @RoleName, @PermissionLevel, @Description);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, request, tx);

        await ReplaceUsersAsync(db, tx, request.RoleId, request.UserPkids);

        var created = await LoadAuditAsync(db, tx, pkid);
        await audit.LogInsertAsync("AppRole", created!, db, tx);

        tx.Commit();
        return pkid;
    }

    public async Task<bool> UpdateAsync(AppRoleRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        // RoleId is the natural key referenced by AppUserRole, so it is not updatable. Loading the
        // "before" row first both serves as the existence check and feeds the audit's changed columns.
        var before = await LoadAuditAsync(db, tx, request.Pkid);

        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync("""
            UPDATE AppRole
            SET    RoleName        = @RoleName,
                   PermissionLevel = @PermissionLevel,
                   Description     = @Description
            WHERE  pkid = @Pkid
            """, request, tx);

        await ReplaceUsersAsync(db, tx, before.RoleId, request.UserPkids);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("AppRole", before, after!, db, tx);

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

        await db.ExecuteAsync("DELETE FROM AppUserRole WHERE RoleId = @RoleId", new { before.RoleId }, tx);
        await db.ExecuteAsync("DELETE FROM AppRole WHERE pkid = @Pkid", new { Pkid = pkid }, tx);

        await audit.LogDeleteAsync("AppRole", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> RoleIdExistsAsync(string roleId, int? excludePkid = null)
    {
        using var db = connectionFactory.Create();
        return await db.ExecuteScalarAsync<int>("""
            SELECT COUNT(1) FROM AppRole
            WHERE RoleId = @RoleId AND (@ExcludePkid IS NULL OR pkid <> @ExcludePkid)
            """, new { RoleId = roleId, ExcludePkid = excludePkid }) > 0;
    }

    /// <summary>n-n write pattern: delete-then-reinsert the AppUserRole rows for this role.</summary>
    private static async Task ReplaceUsersAsync(IDbConnection db, IDbTransaction tx, string roleId, List<int> userPkids)
    {
        await db.ExecuteAsync("DELETE FROM AppUserRole WHERE RoleId = @RoleId", new { RoleId = roleId }, tx);

        if (userPkids.Count == 0) return;

        await db.ExecuteAsync("""
            INSERT INTO AppUserRole (UserId, RoleId)
            SELECT u.UserId, @RoleId FROM AppUser u WHERE u.pkid IN @UserPkids
            """, new { RoleId = roleId, UserPkids = userPkids }, tx);
    }
}
