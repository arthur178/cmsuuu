namespace CMS.API.Models;

/// <summary>
/// Search DTO for Course.
/// </summary>
public class CourseQuery
{
    /// <summary>
    /// LIKE match against Title, OfficialTitle, CourseId, ProdCourseId and FriendlyUrl.
    /// The long nvarchar(4000)/nvarchar(max) content columns are deliberately excluded.
    /// </summary>
    public string? Keyword { get; set; }

    public short? PartnerPkid { get; set; }
    public short? CourseGroupPkid { get; set; }
    public byte? PublishStatusPkid { get; set; }

    public DateOnly? ScheduleOnFrom { get; set; }
    public DateOnly? ScheduleOnTo { get; set; }
    public DateOnly? ScheduleOffFrom { get; set; }
    public DateOnly? ScheduleOffTo { get; set; }

    public bool? CanRepeat { get; set; }
}
