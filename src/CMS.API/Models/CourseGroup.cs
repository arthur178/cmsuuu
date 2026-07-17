namespace CMS.API.Models;

/// <summary>
/// Response model for the CourseGroup (課程群組) table.
/// </summary>
public class CourseGroup
{
    public short Pkid { get; set; }
    public string Description { get; set; } = string.Empty;

    /// <summary>Courses in this group (subquery count).</summary>
    public int CourseCount { get; set; }

    /// <summary>PartnerCourseGroup rows using this group (subquery count).</summary>
    public int PartnerCourseGroupCount { get; set; }
}
