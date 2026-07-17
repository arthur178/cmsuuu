using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/approles")]
[Produces("application/json")]
public class AppRolesController(IAppRoleRepository repository) : ControllerBase
{
    /// <summary>All roles.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<AppRole>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<AppRole>>> GetAll()
        => Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    [ProducesResponseType(typeof(IEnumerable<AppRole>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<AppRole>>> Query([FromBody] AppRoleQuery query)
        => Ok(await repository.QueryAsync(query ?? new AppRoleQuery()));

    /// <summary>Single role, including its assigned users.</summary>
    [HttpGet("{pkid:int}")]
    [ProducesResponseType(typeof(AppRole), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AppRole>> GetByPkid(int pkid)
    {
        var role = await repository.GetByPkidAsync(pkid);
        return role is null ? NotFound() : Ok(role);
    }

    /// <summary>Create a role.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(AppRole), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<AppRole>> Create([FromBody] AppRoleRequest request)
    {
        if (await repository.RoleIdExistsAsync(request.RoleId))
            return Conflict($"角色代碼 '{request.RoleId}' 已存在。");

        var pkid = await repository.CreateAsync(request);
        var created = await repository.GetByPkidAsync(pkid);

        return CreatedAtAction(nameof(GetByPkid), new { pkid }, created);
    }

    /// <summary>Update a role. The pkid comes from the body; RoleId is immutable.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(AppRole), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AppRole>> Update([FromBody] AppRoleRequest request)
    {
        if (request.Pkid <= 0)
            return BadRequest("pkid is required.");

        if (!await repository.UpdateAsync(request))
            return NotFound();

        return Ok(await repository.GetByPkidAsync(request.Pkid));
    }

    /// <summary>Delete a role and its user assignments.</summary>
    [HttpDelete("{pkid:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int pkid)
        => await repository.DeleteAsync(pkid) ? NoContent() : NotFound();
}
