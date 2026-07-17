namespace CMS.API.Models;

/// <summary>
/// Search DTO for FeaturedPromoItem — the grid page filters by the active training-centre tab and
/// the selected week.
/// </summary>
public class FeaturedPromoItemQuery
{
    /// <summary>The active tab. Null returns every centre.</summary>
    public short? TrainingCenterPkid { get; set; }

    /// <summary>Monday of the selected week. The repository filters ScheduleOn over this Monday
    /// through the following Sunday (a 7-day span). Null returns every date.</summary>
    public DateOnly? WeekStart { get; set; }
}
