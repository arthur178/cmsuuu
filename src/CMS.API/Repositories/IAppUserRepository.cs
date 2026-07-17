using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IAppUserRepository
{
    Task<IEnumerable<AppUser>> GetAllAsync();
    Task<IEnumerable<AppUser>> QueryAsync(AppUserQuery query);
    Task<AppUser?> GetByPkidAsync(int pkid);
    Task<int> CreateAsync(AppUserRequest request);
    Task<bool> UpdateAsync(AppUserRequest request);
    Task<bool> DeleteAsync(int pkid);

    /// <summary>Reset PasswordHash to the SysConfig default. False when the pkid does not exist.</summary>
    Task<bool> ResetPasswordAsync(int pkid);

    /// <summary>True when another row (other than <paramref name="excludePkid"/>) already uses this UserId.</summary>
    Task<bool> UserIdExistsAsync(string userId, int? excludePkid = null);
}
