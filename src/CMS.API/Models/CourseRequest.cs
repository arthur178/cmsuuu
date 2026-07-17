using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for Course. FKs travel as pkids; the two n-n relationships travel as pkid lists and
/// are synced delete-then-reinsert.
/// </summary>
public class CourseRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(200)]
    public string Title { get; set; } = string.Empty;

    [StringLength(300)]
    public string? OfficialTitle { get; set; }

    [Required, StringLength(50)]
    public string CourseId { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string ProdCourseId { get; set; } = string.Empty;

    [Required, StringLength(100)]
    public string FriendlyUrl { get; set; } = string.Empty;

    [Range(0, int.MaxValue)]
    public int DisplayOrder { get; set; }

    [Range(1, short.MaxValue)]
    public short PartnerPkid { get; set; }

    /// <summary>Optional — Course.CourseGroup_pkid is nullable.</summary>
    public short? CourseGroupPkid { get; set; }

    [Range(1, 255)]
    public byte PublishStatusPkid { get; set; }

    public DateOnly ScheduleOn { get; set; }
    public DateOnly ScheduleOff { get; set; }

    [Range(0, short.MaxValue)]
    public short Hour { get; set; }

    [Range(0, 999999999)]
    public decimal ListPrice { get; set; }

    [Range(0, 99999999.9)]
    public decimal LearningCredit { get; set; }

    [StringLength(500)]
    public string? Material { get; set; }

    [StringLength(4000)]
    public string? Objective { get; set; }

    [StringLength(500)]
    public string? Target { get; set; }

    [StringLength(4000)]
    public string? Prerequisites { get; set; }

    /// <summary>nvarchar(max) — no length cap.</summary>
    public string? Outline { get; set; }

    /// <summary>nvarchar(max) — no length cap.</summary>
    public string? TowardCertOrExam { get; set; }

    [StringLength(4000)]
    public string? Note { get; set; }

    [StringLength(4000)]
    public string? OtherInfo { get; set; }

    public bool CanRepeat { get; set; }

    /// <summary>Certification.pkid list for the CourseInCertification n-n.</summary>
    public List<int> CertificationPkids { get; set; } = [];

    /// <summary>JobCategory.pkid list (smallint) for the CourseJobCategories n-n.</summary>
    public List<short> JobCategoryPkids { get; set; } = [];
}
