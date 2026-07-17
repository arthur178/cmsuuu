using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for PublishStatus. Unlike every other business table, <see cref="Pkid"/> is
/// caller-supplied on create — PublishStatus.pkid is a plain tinyint, not an IDENTITY column.
/// It is immutable afterwards: Course and Promotion2 rows point at it.
/// </summary>
public class PublishStatusRequest
{
    [Range(1, 255)]
    public byte Pkid { get; set; }

    [Required, StringLength(50)]
    public string Description { get; set; } = string.Empty;

    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }
}
