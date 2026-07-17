namespace CMS.API.Models;

/// <summary>
/// Search DTO for PublishStatus. The three flags are tri-state: null means "no filter".
/// </summary>
public class PublishStatusQuery
{
    /// <summary>LIKE match against Description.</summary>
    public string? Keyword { get; set; }

    public bool? IsDraft { get; set; }
    public bool? IsPublished { get; set; }
    public bool? IsDiscontinued { get; set; }
}
