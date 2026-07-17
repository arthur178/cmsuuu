namespace CMS.API.Models;

/// <summary>
/// Search DTO for AppUser.
/// </summary>
public class AppUserQuery
{
    /// <summary>LIKE match against UserId and UserName.</summary>
    public string? Keyword { get; set; }

    /// <summary>Tri-state: null = no filter, true = active only, false = inactive only.</summary>
    public bool? IsActive { get; set; }

    /// <summary>Restrict to users assigned the AppRole with this pkid (via AppUserRole).</summary>
    public int? RolePkid { get; set; }
}
