using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for AppUser. On update, <see cref="Pkid"/> identifies the row and
/// <see cref="UserId"/> is ignored (the account id is immutable — it is the natural
/// key referenced by AppUserRole).
/// <para>
/// There is deliberately no password field: PasswordHash is seeded from the SysConfig
/// default on create and only changed via the reset-password endpoint. It is never
/// accepted from the client.
/// </para>
/// </summary>
public class AppUserRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(200)]
    public string UserId { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string UserName { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    /// <summary>AppRole.pkid list for the AppUserRole n-n relationship.</summary>
    public List<int> RolePkids { get; set; } = [];
}
