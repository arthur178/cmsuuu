namespace CMS.API.Models;

/// <summary>
/// Response model for the AppRole (角色) table.
/// </summary>
public class AppRole
{
    public int Pkid { get; set; }
    public string RoleId { get; set; } = string.Empty;
    public string RoleName { get; set; } = string.Empty;
    public int PermissionLevel { get; set; }
    public string? Description { get; set; }

    /// <summary>Number of users assigned to this role (AppUserRole n-n count).</summary>
    public int UserCount { get; set; }

    /// <summary>Users assigned to this role. Populated on single-record reads only.</summary>
    public List<AppUser> Users { get; set; } = [];
}
