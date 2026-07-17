using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for CourseGroup. Description is the only writable column in the table.
/// No uniqueness is enforced on it: the schema declares no UNIQUE constraint.
/// </summary>
public class CourseGroupRequest
{
    public short Pkid { get; set; }

    [Required, StringLength(100)]
    public string Description { get; set; } = string.Empty;
}
