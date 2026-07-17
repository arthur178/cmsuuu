using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for Partner. Every non-PK column is updatable — the child tables reference
/// <c>pkid</c>, not <c>AppKey</c>, so the app key is not a natural key and can be changed.
/// No uniqueness is enforced on AppKey: the schema declares no UNIQUE constraint.
/// </summary>
public class PartnerRequest
{
    public short Pkid { get; set; }

    [Required, StringLength(50)]
    public string Name { get; set; } = string.Empty;

    [Required, StringLength(10)]
    public string AppKey { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string NameOnPartnerMenu { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string NameOnCourseDetailPage { get; set; } = string.Empty;

    [Range(0, int.MaxValue)]
    public int DisplayOrder { get; set; }

    [StringLength(50)]
    public string? ImageFilename { get; set; }
}
