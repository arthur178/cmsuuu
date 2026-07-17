using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/lookups")]
[Produces("application/json")]
public class LookupsController(ILookupRepository repository) : ControllerBase
{
    /// <summary>Slim AppUser options for multi-select controls.</summary>
    [HttpGet("appusers")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetAppUsers()
        => Ok(await repository.GetAppUsersAsync());

    /// <summary>Slim AppRole options for select controls.</summary>
    [HttpGet("approles")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetAppRoles()
        => Ok(await repository.GetAppRolesAsync());

    /// <summary>Slim PublishStatus options for select controls (Course / Promotion forms).</summary>
    [HttpGet("publish-statuses")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetPublishStatuses()
        => Ok(await repository.GetPublishStatusesAsync());

    /// <summary>Slim Partner options for select controls (Course / Certification / Promotion forms).</summary>
    [HttpGet("partners")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetPartners()
        => Ok(await repository.GetPartnersAsync());

    /// <summary>Slim CourseGroup options for select controls (Course / PartnerCourseGroup forms).</summary>
    [HttpGet("course-groups")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetCourseGroups()
        => Ok(await repository.GetCourseGroupsAsync());

    /// <summary>Slim Certification options for the Course n-n multi-select.</summary>
    [HttpGet("certifications")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetCertifications()
        => Ok(await repository.GetCertificationsAsync());

    /// <summary>Slim JobCategory options for the Course n-n multi-select.</summary>
    [HttpGet("job-categories")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetJobCategories()
        => Ok(await repository.GetJobCategoriesAsync());

    /// <summary>Slim TrainingCenter options for the FeaturedPromoItem grid tabs.</summary>
    [HttpGet("training-centers")]
    [ProducesResponseType(typeof(IEnumerable<LookupItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<LookupItem>>> GetTrainingCenters()
        => Ok(await repository.GetTrainingCentersAsync());

    /// <summary>Promotion2 options (with Topic / Description) for the FeaturedPromoItem PromoCode picker.</summary>
    [HttpGet("promotions")]
    [ProducesResponseType(typeof(IEnumerable<PromotionLookup>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<PromotionLookup>>> GetPromotions()
        => Ok(await repository.GetPromotionsAsync());
}
