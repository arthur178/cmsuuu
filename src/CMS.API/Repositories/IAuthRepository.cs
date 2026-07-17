using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IAuthRepository
{
    /// <summary>
    /// Credential record + role ids for the given UserId, or null when no such user exists.
    /// Includes PasswordHash and IsActive so the caller can run the login check.
    /// </summary>
    Task<AuthUser?> GetCredentialAsync(string userId);

    /// <summary>
    /// The JWT signing secret: the <c>symmetricSecurityKey</c> property of the JSON stored in
    /// SysConfig where configKey = 'appConfig'. Read at runtime; never hard-coded.
    /// </summary>
    Task<string> GetSigningKeyAsync();

    /// <summary>
    /// Updates only the UserName of the given user. UserId is the immutable natural key, so it is
    /// used to locate the row but never changed; PasswordHash and roles are untouched. Returns true
    /// when a row was updated, false when no user has that UserId.
    /// </summary>
    Task<bool> UpdateUserNameAsync(string userId, string userName);

    /// <summary>
    /// Sets the given user's PasswordHash (already SHA-256 + Base64 encoded by the caller) and stamps
    /// PasswordUpdatedTime with the current UTC time. UserId locates the row but is not changed.
    /// Returns true when a row was updated, false when no user has that UserId.
    /// </summary>
    Task<bool> UpdatePasswordAsync(string userId, string passwordHash);
}
