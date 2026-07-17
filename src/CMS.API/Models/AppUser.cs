namespace CMS.API.Models;

/// <summary>
/// Response model for the AppUser (使用者) table.
/// </summary>
public class AppUser
{
    public int Pkid { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime? PasswordUpdatedTime { get; set; }

    /// <summary>Number of roles assigned to this user (AppUserRole n-n count).</summary>
    public int RoleCount { get; set; }

    /// <summary>Roles assigned to this user. Populated on single-record reads only.</summary>
    public List<AppRole> Roles { get; set; } = [];

    // PasswordHash is intentionally absent — it is never serialised to the client.
}
