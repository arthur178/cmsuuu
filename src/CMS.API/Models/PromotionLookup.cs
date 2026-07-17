namespace CMS.API.Models;

/// <summary>
/// Richer lookup option for the PromoCode picker on the FeaturedPromoItem form. Beyond the pkid it
/// carries the Topic / Description so selecting a PromoCode can pre-fill those fields.
/// </summary>
public class PromotionLookup
{
    public int Pkid { get; set; }
    public string PromoCode { get; set; } = string.Empty;
    public string Topic { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}
