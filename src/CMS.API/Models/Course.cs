namespace CMS.API.Models;

/// <summary>
/// Response model for the Course (課程) table.
/// </summary>
public class Course
{
    public int Pkid { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? OfficialTitle { get; set; }
    public string CourseId { get; set; } = string.Empty;
    public string ProdCourseId { get; set; } = string.Empty;
    public string FriendlyUrl { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }

    public short PartnerPkid { get; set; }
    public short? CourseGroupPkid { get; set; }
    public byte PublishStatusPkid { get; set; }

    public DateOnly ScheduleOn { get; set; }
    public DateOnly ScheduleOff { get; set; }
    public short Hour { get; set; }
    public decimal ListPrice { get; set; }
    public decimal LearningCredit { get; set; }

    public string? Material { get; set; }
    public string? Objective { get; set; }
    public string? Target { get; set; }
    public string? Prerequisites { get; set; }
    public string? Outline { get; set; }
    public string? TowardCertOrExam { get; set; }
    public string? Note { get; set; }
    public string? OtherInfo { get; set; }
    public bool CanRepeat { get; set; }

    /// <summary>FK nav object. Only the identifying columns are selected — the count properties on
    /// <see cref="Models.Partner"/> are not populated here and stay 0.</summary>
    public Partner? Partner { get; set; }

    /// <summary>FK nav object. Null when CourseGroup_pkid is null — the FK is optional.</summary>
    public CourseGroup? CourseGroup { get; set; }

    /// <summary>FK nav object.</summary>
    public PublishStatus? PublishStatus { get; set; }

    /// <summary>CourseInCertification n-n. Populated on single-record reads only.</summary>
    public List<int> CertificationPkids { get; set; } = [];
    public List<string> CertificationNames { get; set; } = [];

    /// <summary>CourseJobCategories n-n. Populated on single-record reads only.</summary>
    public List<short> JobCategoryPkids { get; set; } = [];
    public List<string> JobCategoryNames { get; set; } = [];

    // Child-row counts. These drive the delete guard — see ICourseRepository.IsInUseAsync.
    public int FaqCount { get; set; }
    public int RelatedLinkCount { get; set; }
    public int HotCourseCount { get; set; }

    /// <summary>CourseRecomm rows naming this course, in either direction. That table has no FK.</summary>
    public int RecommCount { get; set; }

    public int CertificationCount { get; set; }
    public int JobCategoryCount { get; set; }
}
