namespace CMS.API.Models;

/// <summary>
/// Response model for the FeaturedPromoItem (上稿作業) table — one scheduled promo slot for a
/// training centre on a given day. The list page renders these as a week × slot grid.
/// </summary>
public class FeaturedPromoItem
{
    public int Pkid { get; set; }

    /// <summary>SQL <c>date</c> — the day this promo is featured. Exchanged as bare <c>yyyy-MM-dd</c>.</summary>
    public DateOnly ScheduleOn { get; set; }

    public short TrainingCenterPkid { get; set; }

    /// <summary>1, 2 or 3 — the ordering slot within a (day, centre). Unique together with those two.</summary>
    public byte Slot { get; set; }

    public int PromotionPkid { get; set; }

    public string Topic { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;

    /// <summary>FK nav object — Promotion2. Only the identifying PromoCode is carried; the list column
    /// looks the promo up by <see cref="PromotionPkid"/>.</summary>
    public PromotionRef? Promotion { get; set; }

    /// <summary>FK nav object — TrainingCenter (Name only).</summary>
    public TrainingCenterRef? TrainingCenter { get; set; }
}

/// <summary>Slim Promotion2 nav object carried on each FeaturedPromoItem.</summary>
public class PromotionRef
{
    public int Pkid { get; set; }
    public string PromoCode { get; set; } = string.Empty;
}

/// <summary>Slim TrainingCenter nav object carried on each FeaturedPromoItem.</summary>
public class TrainingCenterRef
{
    public short Pkid { get; set; }
    public string Name { get; set; } = string.Empty;
}
