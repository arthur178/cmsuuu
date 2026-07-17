using System.Text.Json;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class AuthRepository(IDbConnectionFactory connectionFactory) : IAuthRepository
{
    public async Task<AuthUser?> GetCredentialAsync(string userId)
    {
        using var db = connectionFactory.Create();

        // PasswordHash is selected here (unlike AppUserRepository) — it is needed for the login
        // check but never flows past AuthController into a response.
        var user = await db.QuerySingleOrDefaultAsync<AuthUser>("""
            SELECT  UserId       AS UserId,
                    UserName     AS UserName,
                    IsActive     AS IsActive,
                    PasswordHash AS PasswordHash
            FROM    AppUser
            WHERE   UserId = @UserId
            """, new { UserId = userId });

        if (user is null) return null;

        var roleIds = await db.QueryAsync<string>(
            "SELECT RoleId FROM AppUserRole WHERE UserId = @UserId", new { UserId = userId });

        user.RoleIds = roleIds.ToList();
        return user;
    }

    public async Task<string> GetSigningKeyAsync()
    {
        using var db = connectionFactory.Create();

        var configValue = await db.ExecuteScalarAsync<string?>(
            "SELECT configValue FROM SysConfig WHERE configKey = 'appConfig'")
            ?? throw new InvalidOperationException("SysConfig 'appConfig' is missing.");

        using var doc = JsonDocument.Parse(configValue);
        if (!doc.RootElement.TryGetProperty("symmetricSecurityKey", out var keyElement)
            || keyElement.GetString() is not { Length: > 0 } signingKey)
        {
            throw new InvalidOperationException("SysConfig 'appConfig' has no 'symmetricSecurityKey'.");
        }

        return signingKey;
    }

    public async Task<bool> UpdateUserNameAsync(string userId, string userName)
    {
        using var db = connectionFactory.Create();

        // UserId is the natural key AppUserRole references, so it locates the row but is not changed.
        // PasswordHash / PasswordUpdatedTime and the AppUserRole rows are intentionally left alone.
        var rows = await db.ExecuteAsync(
            "UPDATE AppUser SET UserName = @UserName WHERE UserId = @UserId",
            new { UserId = userId, UserName = userName });

        return rows > 0;
    }

    public async Task<bool> UpdatePasswordAsync(string userId, string passwordHash)
    {
        using var db = connectionFactory.Create();

        // Mirrors the AppUser reset-password write: set the new hash and stamp the update time with
        // SYSUTCDATETIME(). UserName and the AppUserRole rows are left untouched.
        var rows = await db.ExecuteAsync("""
            UPDATE AppUser
            SET    PasswordHash = @PasswordHash,
                   PasswordUpdatedTime = SYSUTCDATETIME()
            WHERE  UserId = @UserId
            """, new { UserId = userId, PasswordHash = passwordHash });

        return rows > 0;
    }
}
