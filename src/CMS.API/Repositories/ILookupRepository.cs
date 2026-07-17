using CMS.API.Models;

namespace CMS.API.Repositories;

public interface ILookupRepository
{
    Task<IEnumerable<LookupItem>> GetAppUsersAsync();
    Task<IEnumerable<LookupItem>> GetAppRolesAsync();
    Task<IEnumerable<LookupItem>> GetPublishStatusesAsync();
    Task<IEnumerable<LookupItem>> GetPartnersAsync();
    Task<IEnumerable<LookupItem>> GetCourseGroupsAsync();
    Task<IEnumerable<LookupItem>> GetCertificationsAsync();
    Task<IEnumerable<LookupItem>> GetJobCategoriesAsync();
    Task<IEnumerable<LookupItem>> GetTrainingCentersAsync();

    /// <summary>Richer Promotion2 options for the FeaturedPromoItem PromoCode picker.</summary>
    Task<IEnumerable<PromotionLookup>> GetPromotionsAsync();
}
