using System.ComponentModel.DataAnnotations;

namespace CMS.API.Models;

/// <summary>
/// Write DTO for FeaturedPromoItem. The Promotion FK travels as a pkid — the form resolves it from
/// a PromoCode lookup before saving.
/// </summary>
public class FeaturedPromoItemRequest
{
    public int Pkid { get; set; }

    public DateOnly ScheduleOn { get; set; }

    [Range(1, short.MaxValue)]
    public short TrainingCenterPkid { get; set; }

    /// <summary>Business slots are 1..3 — the grid never shows more.</summary>
    [Range(1, 3)]
    public byte Slot { get; set; }

    [Range(1, int.MaxValue)]
    public int PromotionPkid { get; set; }

    [Required, StringLength(100)]
    public string Topic { get; set; } = string.Empty;

    [Required, StringLength(300)]
    public string Description { get; set; } = string.Empty;
}
