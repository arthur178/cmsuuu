using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/featuredpromoitems")]
[Produces("application/json")]
public class FeaturedPromoItemsController(IFeaturedPromoItemRepository repository) : ControllerBase
{
    /// <summary>Every featured promo, with its Promotion / TrainingCenter nav objects.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<FeaturedPromoItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<FeaturedPromoItem>>> GetAll()
        => Ok(await repository.GetAllAsync());

    /// <summary>Filtered search — by training-centre tab and/or the selected week.</summary>
    [HttpPost("query")]
    [ProducesResponseType(typeof(IEnumerable<FeaturedPromoItem>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<FeaturedPromoItem>>> Query([FromBody] FeaturedPromoItemQuery query)
        => Ok(await repository.QueryAsync(query ?? new FeaturedPromoItemQuery()));

    /// <summary>Single featured promo.</summary>
    [HttpGet("{pkid:int}")]
    [ProducesResponseType(typeof(FeaturedPromoItem), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<FeaturedPromoItem>> GetByPkid(int pkid)
    {
        var item = await repository.GetByPkidAsync(pkid);
        return item is null ? NotFound() : Ok(item);
    }

    /// <summary>
    /// Create a featured promo. Refused with 409 when the (day, centre, slot) is already taken —
    /// that trio is the table's UNIQUE index.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(FeaturedPromoItem), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<FeaturedPromoItem>> Create([FromBody] FeaturedPromoItemRequest request)
    {
        if (await repository.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot))
            return Conflict($"{request.ScheduleOn:M/d} 第 {request.Slot} 個位置已有上稿資料。");

        var pkid = await repository.CreateAsync(request);
        var created = await repository.GetByPkidAsync(pkid);

        return CreatedAtAction(nameof(GetByPkid), new { pkid }, created);
    }

    /// <summary>Update a featured promo. The pkid comes from the body.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(FeaturedPromoItem), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<FeaturedPromoItem>> Update([FromBody] FeaturedPromoItemRequest request)
    {
        if (request.Pkid <= 0)
            return BadRequest("pkid is required.");

        if (await repository.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot, request.Pkid))
            return Conflict($"{request.ScheduleOn:M/d} 第 {request.Slot} 個位置已有上稿資料。");

        if (!await repository.UpdateAsync(request))
            return NotFound();

        return Ok(await repository.GetByPkidAsync(request.Pkid));
    }

    /// <summary>Delete a featured promo.</summary>
    [HttpDelete("{pkid:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int pkid)
        => await repository.DeleteAsync(pkid) ? NoContent() : NotFound();

    /// <summary>
    /// Move a row one slot up or down, swapping with the row that holds the target slot. The grid's
    /// <c>+</c> link moves down (1 → 2), <c>-</c> moves up (2 → 1).
    /// </summary>
    [HttpPost("{pkid:int}/move")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Move(int pkid, [FromQuery] string direction)
    {
        var delta = direction switch
        {
            "down" => 1,
            "up" => -1,
            _ => 0,
        };
        if (delta == 0)
            return BadRequest("direction must be 'up' or 'down'.");

        return await repository.MoveSlotAsync(pkid, delta) switch
        {
            MoveSlotResult.Moved => NoContent(),
            MoveSlotResult.OutOfRange => BadRequest("已在邊界，無法再移動。"),
            _ => NotFound(),
        };
    }
}
