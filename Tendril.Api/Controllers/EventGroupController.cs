using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Tendril.Api.Dtos;
using Tendril.Core.Domain.Entities;
using Tendril.Core.Interfaces.Repositories;

namespace Tendril.Api.Controllers;

[ApiController]
[Route("event-groups")]
public class EventGroupController(IEventGroupRepository eventGroups, IMapper mapper) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<EventGroupDto>>> GetAll(CancellationToken cancellationToken)
    {
        var list = await eventGroups.GetAllAsync(cancellationToken);

        return Ok(mapper.Map<IEnumerable<EventGroupDto>>(list));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<EventGroupDto>> Get(Guid id, CancellationToken cancellationToken)
    {
        var eventGroup = await eventGroups.GetByIdAsync(id, cancellationToken);

        if (eventGroup is null) return NotFound();

        return Ok(mapper.Map<EventGroupDto>(eventGroup));
    }

    [HttpPost]
    [Authorize]
    public async Task<ActionResult<EventGroupDto>> Create(EventGroupDto request, CancellationToken cancellationToken)
    {
        var eventGroup = new EventGroup
        {
            Id = Guid.NewGuid(),
            Name = request.Name
        };

        await eventGroups.AddAsync(eventGroup, cancellationToken);

        return CreatedAtAction(nameof(Get), new { id = eventGroup.Id }, mapper.Map<EventGroupDto>(eventGroup));
    }

    [HttpPut("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> Update(Guid id, EventGroupDto request, CancellationToken cancellationToken)
    {
        var eventGroup = await eventGroups.GetByIdAsync(id, cancellationToken);

        if (eventGroup is null) return NotFound();

        eventGroup.Name = request.Name;

        await eventGroups.UpdateAsync(eventGroup, cancellationToken);

        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var eventGroup = await eventGroups.GetByIdAsync(id, cancellationToken);

        if (eventGroup is null) return NotFound();

        await eventGroups.DeleteAsync(eventGroup, cancellationToken);

        return NoContent();
    }
}
