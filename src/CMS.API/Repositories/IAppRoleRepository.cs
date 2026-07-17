using CMS.API.Models;

namespace CMS.API.Repositories;

public interface IAppRoleRepository
{
    Task<IEnumerable<AppRole>> GetAllAsync();
    Task<IEnumerable<AppRole>> QueryAsync(AppRoleQuery query);
    Task<AppRole?> GetByPkidAsync(int pkid);
    Task<int> CreateAsync(AppRoleRequest request);
    Task<bool> UpdateAsync(AppRoleRequest request);
    Task<bool> DeleteAsync(int pkid);

    /// <summary>True when another row (other than <paramref name="excludePkid"/>) already uses this RoleId.</summary>
    Task<bool> RoleIdExistsAsync(string roleId, int? excludePkid = null);
}
