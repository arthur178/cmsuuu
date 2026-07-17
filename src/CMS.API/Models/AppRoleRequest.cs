using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for AppRole. On update, <see cref="Pkid"/> identifies the row and
/// <see cref="RoleId"/> is ignored (the role code is immutable — it is the natural
/// key referenced by AppUserRole).
/// </summary>
public class AppRoleRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(200)]
    public string RoleId { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string RoleName { get; set; } = string.Empty;

    [Required, Range(1, int.MaxValue)]
    public int PermissionLevel { get; set; } = 100;

    [StringLength(400)]
    public string? Description { get; set; }

    /// <summary>AppUser.pkid list for the AppUserRole n-n relationship.</summary>
    public List<int> UserPkids { get; set; } = [];
}
