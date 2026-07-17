using CMS.API.Models;

namespace CMS.API.Repositories;

/// <summary>Outcome of a slot move — see <see cref="IFeaturedPromoItemRepository.MoveSlotAsync"/>.</summary>
public enum MoveSlotResult
{
    NotFound,
    /// <summary>Target slot fell outside the 1..3 range — the row is already at an edge.</summary>
    OutOfRange,
    Moved,
}

public interface IFeaturedPromoItemRepository
{
    Task<IEnumerable<FeaturedPromoItem>> GetAllAsync();
    Task<IEnumerable<FeaturedPromoItem>> QueryAsync(FeaturedPromoItemQuery query);
    Task<FeaturedPromoItem?> GetByPkidAsync(int pkid);

    Task<int> CreateAsync(FeaturedPromoItemRequest request);
    Task<bool> UpdateAsync(FeaturedPromoItemRequest request);
    Task<bool> DeleteAsync(int pkid);

    /// <summary>
    /// True when another row already occupies this (ScheduleOn, TrainingCenter, Slot) — the table's
    /// UNIQUE index. <paramref name="excludePkid"/> lets an update ignore the row being edited.
    /// </summary>
    Task<bool> SlotTakenAsync(DateOnly scheduleOn, short trainingCenterPkid, byte slot, int excludePkid = 0);

    /// <summary>
    /// Shift a row one slot up (delta -1) or down (delta +1), swapping with whatever row currently
    /// holds the target slot. The swap stages through slot 0 to avoid tripping the UNIQUE index.
    /// </summary>
    Task<MoveSlotResult> MoveSlotAsync(int pkid, int delta);
}
