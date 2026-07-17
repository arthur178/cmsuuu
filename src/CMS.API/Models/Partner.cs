namespace CMS.API.Models;

/// <summary>
/// Response model for the Partner (合作廠商) table.
/// </summary>
public class Partner
{
    public short Pkid { get; set; }
    public string Name { get; set; } = string.Empty;
    public string AppKey { get; set; } = string.Empty;
    public string NameOnPartnerMenu { get; set; } = string.Empty;
    public string NameOnCourseDetailPage { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public string? ImageFilename { get; set; }

    /// <summary>Courses referencing this partner (subquery count).</summary>
    public int CourseCount { get; set; }

    /// <summary>Certifications referencing this partner (subquery count).</summary>
    public int CertificationCount { get; set; }

    /// <summary>PartnerCourseGroup rows referencing this partner (subquery count).</summary>
    public int CourseGroupCount { get; set; }

    /// <summary>Promotions referencing this partner (subquery count).</summary>
    public int PromotionCount { get; set; }

    /// <summary>Seminars referencing this partner (subquery count). Note: that FK is NOT enforced by the DB.</summary>
    public int SeminarCount { get; set; }
}
