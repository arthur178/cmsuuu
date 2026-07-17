namespace CMS.API.Models;

/// <summary>
/// Response model for the PublishStatus (發布狀態) table.
/// </summary>
public class PublishStatus
{
    /// <summary>tinyint — NOT an identity column; the caller supplies it on create.</summary>
    public byte Pkid { get; set; }

    public string Description { get; set; } = string.Empty;
    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }

    /// <summary>Courses referencing this status (subquery count).</summary>
    public int CourseCount { get; set; }

    /// <summary>Promotions referencing this status (subquery count).</summary>
    public int PromotionCount { get; set; }
}
