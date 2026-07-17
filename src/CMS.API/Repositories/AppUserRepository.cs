using System.Data;
using System.Text.Json;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AppUserRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit) : IAppUserRepository
{
    /// <summary>
    /// Scalar snapshot of an AppUser row for auditing (first string column = UserId). PasswordHash is
    /// deliberately excluded — it must not leave the backend, and the standard CRUD paths never touch it.
    /// </summary>
    private sealed class AppUserAudit
    {
        public int Pkid { get; set; }
        public string UserId { get; set; } = string.Empty;
        public string UserName { get; set; } = string.Empty;
        public bool IsActive { get; set; }
        public DateTime? PasswordUpdatedTime { get; set; }
    }

    private const string AuditSelect = """
        SELECT pkid AS Pkid, UserId, UserName, IsActive, PasswordUpdatedTime
        FROM   AppUser WHERE pkid = @Pkid
        """;

    private static Task<AppUserAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, int pkid) =>
        db.QuerySingleOrDefaultAsync<AppUserAudit>(AuditSelect, new { Pkid = pkid }, tx);

    // PasswordHash is deliberately never selected — it must not leave the backend.
    private const string SelectList = """
        SELECT  u.pkid                  AS Pkid,
                u.UserId                AS UserId,
                u.UserName              AS UserName,
                u.IsActive              AS IsActive,
                u.PasswordUpdatedTime   AS PasswordUpdatedTime,
                (SELECT COUNT(1) FROM AppUserRole ur WHERE ur.UserId = u.UserId) AS RoleCount
        FROM    AppUser u
        """;

    public async Task<IEnumerable<AppUser>> GetAllAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<AppUser>($"{SelectList} ORDER BY u.UserId");
    }

    public async Task<IEnumerable<AppUser>> QueryAsync(AppUserQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            where.Add("(u.UserId LIKE @Keyword OR u.UserName LIKE @Keyword)");
            p.Add("Keyword", $"%{query.Keyword.Trim()}%");
        }

        if (query.IsActive.HasValue)
        {
            where.Add("u.IsActive = @IsActive");
            p.Add("IsActive", query.IsActive.Value);
        }

        if (query.RolePkid.HasValue)
        {
            where.Add("""
                EXISTS (SELECT 1 FROM AppUserRole ur
                        JOIN AppRole r ON r.RoleId = ur.RoleId
                        WHERE ur.UserId = u.UserId AND r.pkid = @RolePkid)
                """);
            p.Add("RolePkid", query.RolePkid.Value);
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + " ORDER BY u.UserId";

        using var db = connectionFactory.Create();
        return await db.QueryAsync<AppUser>(sql, p);
    }

    public async Task<AppUser?> GetByPkidAsync(int pkid)
    {
        using var db = connectionFactory.Create();

        var user = await db.QuerySingleOrDefaultAsync<AppUser>(
            $"{SelectList} WHERE u.pkid = @Pkid", new { Pkid = pkid });

        if (user is null) return null;

        // n-n: separate query on the same connection.
        var roles = await db.QueryAsync<AppRole>("""
            SELECT  r.pkid              AS Pkid,
                    r.RoleId            AS RoleId,
                    r.RoleName          AS RoleName,
                    r.PermissionLevel   AS PermissionLevel,
                    r.Description       AS Description
            FROM    AppUserRole ur
            JOIN    AppRole r ON r.RoleId = ur.RoleId
            WHERE   ur.UserId = @UserId
            ORDER BY r.PermissionLevel, r.RoleId
            """, new { user.UserId });

        user.Roles = roles.ToList();
        return user;
    }

    public async Task<int> CreateAsync(AppUserRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var passwordHash = await GetDefaultPasswordHashAsync(db, tx);

        var pkid = await db.ExecuteScalarAsync<int>("""
            INSERT INTO AppUser (UserId, UserName, IsActive, PasswordHash, PasswordUpdatedTime)
            VALUES (@UserId, @UserName, @IsActive, @PasswordHash, SYSUTCDATETIME());
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, new { request.UserId, request.UserName, request.IsActive, PasswordHash = passwordHash }, tx);

        await ReplaceRolesAsync(db, tx, request.UserId, request.RolePkids);

        var created = await LoadAuditAsync(db, tx, pkid);
        await audit.LogInsertAsync("AppUser", created!, db, tx);

        tx.Commit();
        return pkid;
    }

    public async Task<bool> UpdateAsync(AppUserRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        // UserId is the natural key referenced by AppUserRole, so it is not updatable. The "before"
        // snapshot doubles as the existence check and feeds the audit's changed-column list.
        var before = await LoadAuditAsync(db, tx, request.Pkid);

        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        // PasswordHash / PasswordUpdatedTime are intentionally not updated here.
        await db.ExecuteAsync("""
            UPDATE AppUser
            SET    UserName = @UserName,
                   IsActive = @IsActive
            WHERE  pkid = @Pkid
            """, new { request.UserName, request.IsActive, request.Pkid }, tx);

        await ReplaceRolesAsync(db, tx, before.UserId, request.RolePkids);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("AppUser", before, after!, db, tx);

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

        await db.ExecuteAsync("DELETE FROM AppUserRole WHERE UserId = @UserId", new { before.UserId }, tx);
        await db.ExecuteAsync("DELETE FROM AppUser WHERE pkid = @Pkid", new { Pkid = pkid }, tx);

        await audit.LogDeleteAsync("AppUser", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> ResetPasswordAsync(int pkid)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var exists = await db.ExecuteScalarAsync<int>(
            "SELECT COUNT(1) FROM AppUser WHERE pkid = @Pkid", new { Pkid = pkid }, tx) > 0;

        if (!exists)
        {
            tx.Rollback();
            return false;
        }

        var passwordHash = await GetDefaultPasswordHashAsync(db, tx);

        await db.ExecuteAsync("""
            UPDATE AppUser
            SET    PasswordHash = @PasswordHash,
                   PasswordUpdatedTime = SYSUTCDATETIME()
            WHERE  pkid = @Pkid
            """, new { PasswordHash = passwordHash, Pkid = pkid }, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> UserIdExistsAsync(string userId, int? excludePkid = null)
    {
        using var db = connectionFactory.Create();
        return await db.ExecuteScalarAsync<int>("""
            SELECT COUNT(1) FROM AppUser
            WHERE UserId = @UserId AND (@ExcludePkid IS NULL OR pkid <> @ExcludePkid)
            """, new { UserId = userId, ExcludePkid = excludePkid }) > 0;
    }

    /// <summary>n-n write pattern: delete-then-reinsert the AppUserRole rows for this user.</summary>
    private static async Task ReplaceRolesAsync(IDbConnection db, IDbTransaction tx, string userId, List<int> rolePkids)
    {
        await db.ExecuteAsync("DELETE FROM AppUserRole WHERE UserId = @UserId", new { UserId = userId }, tx);

        if (rolePkids.Count == 0) return;

        await db.ExecuteAsync("""
            INSERT INTO AppUserRole (UserId, RoleId)
            SELECT @UserId, r.RoleId FROM AppRole r WHERE r.pkid IN @RolePkids
            """, new { UserId = userId, RolePkids = rolePkids }, tx);
    }

    /// <summary>
    /// Reads the default password from SysConfig (configKey='appConfig', JSON property
    /// 'defaultPassword') and returns its SHA-256/Base64 hash.
    /// </summary>
    private static async Task<string> GetDefaultPasswordHashAsync(IDbConnection db, IDbTransaction tx)
    {
        var configValue = await db.ExecuteScalarAsync<string?>(
            "SELECT configValue FROM SysConfig WHERE configKey = 'appConfig'", transaction: tx)
            ?? throw new InvalidOperationException("SysConfig 'appConfig' is missing.");

        using var doc = JsonDocument.Parse(configValue);
        if (!doc.RootElement.TryGetProperty("defaultPassword", out var pwd) || pwd.GetString() is not { Length: > 0 } plaintext)
            throw new InvalidOperationException("SysConfig 'appConfig' has no 'defaultPassword'.");

        return PasswordHasher.HashSha256(plaintext);
    }
}
