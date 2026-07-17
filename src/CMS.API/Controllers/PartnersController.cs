using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/partners")]
[Produces("application/json")]
public class PartnersController(IPartnerRepository repository) : ControllerBase
{
    /// <summary>All partners.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<Partner>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<Partner>>> GetAll()
        => Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    [ProducesResponseType(typeof(IEnumerable<Partner>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<Partner>>> Query([FromBody] PartnerQuery query)
        => Ok(await repository.QueryAsync(query ?? new PartnerQuery()));

    /// <summary>Single partner.</summary>
    [HttpGet("{pkid:int}")]
    [ProducesResponseType(typeof(Partner), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<Partner>> GetByPkid(short pkid)
    {
        var partner = await repository.GetByPkidAsync(pkid);
        return partner is null ? NotFound() : Ok(partner);
    }

    /// <summary>Create a partner. AppKey is not checked for uniqueness — the schema declares no such constraint.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(Partner), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<Partner>> Create([FromBody] PartnerRequest request)
    {
        var pkid = await repository.CreateAsync(request);
        var created = await repository.GetByPkidAsync(pkid);

        return CreatedAtAction(nameof(GetByPkid), new { pkid }, created);
    }

    /// <summary>Update a partner. The pkid comes from the body.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(Partner), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<Partner>> Update([FromBody] PartnerRequest request)
    {
        if (request.Pkid <= 0)
            return BadRequest("pkid is required.");

        if (!await repository.UpdateAsync(request))
            return NotFound();

        return Ok(await repository.GetByPkidAsync(request.Pkid));
    }

    /// <summary>
    /// Delete a partner. Blocked while any Course, Certification, PartnerCourseGroup, Promotion2
    /// or Seminar still references it.
    /// </summary>
    [HttpDelete("{pkid:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(short pkid)
    {
        if (await repository.IsInUseAsync(pkid))
            return Conflict($"主代碼 '{pkid}' 已被課程、認證、課程群組、活動或說明會使用，無法刪除。");

        return await repository.DeleteAsync(pkid) ? NoContent() : NotFound();
    }
}
