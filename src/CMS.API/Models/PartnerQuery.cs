namespace CMS.API.Models;

/// <summary>
/// Search DTO for Partner.
/// </summary>
public class PartnerQuery
{
    /// <summary>LIKE match against Name, AppKey, NameOnPartnerMenu and NameOnCourseDetailPage.</summary>
    public string? Keyword { get; set; }
}
