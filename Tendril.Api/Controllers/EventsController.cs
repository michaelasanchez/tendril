using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Tendril.Api.Dtos;
using Tendril.Core.Domain.Entities;
using Tendril.Core.Domain.Enums;
using Tendril.Core.Domain.Filters;
using Tendril.Core.Interfaces.Repositories;

namespace Tendril.Api.Controllers;

[ApiController]
[Route("events")]
public class EventsController(
    IEventRepository events,
    IEventRevisionRepository eventRevisions,
    ITagRepository tags,
    IMapper mapper) : ControllerBase
{
    [HttpGet("search")]
    public async Task<ActionResult<EventResponse>> Search(
        [FromQuery] DateTimeOffset? startDate,
        [FromQuery] DateTimeOffset? endDate,
        [FromQuery] string? title,
        [FromQuery(Name = "category")] List<Guid>? categoryIds,
        [FromQuery(Name = "venue")] List<Guid>? venueIds,
        [FromQuery] int? limit,
        [FromQuery] Guid? cursor,
        CancellationToken cancellationToken)
    {
        var filter = new EventFilter
        {
            StartDate = startDate ?? DateTime.Today,
            EndDate = endDate,
            Title = title,
            CategoryIds = categoryIds,
            VenueIds = venueIds
        };

        var result = await events.GetPublished(filter, limit, cursor, cancellationToken);

        return Ok(new EventResponse
        {
            Items = mapper.Map<List<EventDto>>(result.Items),
            CategoryIds = [.. result.Items
                .Where(x => x.CategoryId is not null)
                .Select(x => x.CategoryId!.Value)
                .Distinct()],
            VenueIds = [.. result.Items
                .Where(x => x.VenueId is not null)
                .Select(x => x.VenueId!.Value)
                .Distinct()],
            NextCursor = result.NextCursor,
            HasNextPage = result.HasNextPage,
            TotalCount = result.TotalCount
        });
    }

    [HttpGet("all")]
    [Authorize]
    public async Task<ActionResult<AdminEventResponse>> GetAll(
        [FromQuery] string? title,
        [FromQuery] EventStatus? status,
        [FromQuery] Guid? scraperId,
        [FromQuery] Guid? categoryId,
        [FromQuery] bool uncategorized,
        [FromQuery] DateTimeOffset? startDate,
        [FromQuery] DateTimeOffset? endDate,
        [FromQuery] int? limit,
        [FromQuery] Guid? cursor,
        CancellationToken cancellationToken)
    {
        var filter = new EventFilter
        {
            Title = title,
            Status = status,
            ScraperId = scraperId,
            CategoryId = categoryId,
            Uncategorized = uncategorized,
            StartDate = startDate,
            EndDate = endDate
        };

        var result = await events.GetAll(filter, limit, cursor, cancellationToken);

        return Ok(new AdminEventResponse
        {
            Items = mapper.Map<List<AdminEventDto>>(result.Items),
            CategoryIds = [.. result.Items
                .Where(x => x.CategoryId is not null)
                .Select(x => x.CategoryId!.Value)
                .Distinct()],
            VenueIds = [.. result.Items
                .Where(x => x.VenueId is not null)
                .Select(x => x.VenueId!.Value)
                .Distinct()],
            NextCursor = result.NextCursor,
            HasNextPage = result.HasNextPage,
            TotalCount = result.TotalCount
        });
    }

    [HttpPatch("all")]
    [Authorize]
    public async Task<ActionResult> UpdateAllMatching(
        [FromBody] PatchEventsByFilterRequest request,
        CancellationToken cancellationToken)
    {
        var filter = new EventFilter
        {
            Title = request.Filter.Title,
            Status = request.Filter.Status,
            ScraperId = request.Filter.ScraperId,
            CategoryId = request.Filter.CategoryId,
            Uncategorized = request.Filter.Uncategorized,
            StartDate = request.Filter.StartDate,
            EndDate = request.Filter.EndDate
        };

        if (string.IsNullOrWhiteSpace(filter.Title) &&
            filter.Status is null &&
            filter.ScraperId is null &&
            filter.CategoryId is null &&
            !filter.Uncategorized &&
            filter.StartDate is null &&
            filter.EndDate is null)
        {
            return BadRequest("At least one filter is required for an all-matching update.");
        }

        var matchingEvents = await events.GetByFilter(filter, cancellationToken);
        if (matchingEvents.Count != request.ExpectedCount)
        {
            return Conflict(new
            {
                message = "The matching event count changed. Refresh the filtered list before applying this update.",
                actualCount = matchingEvents.Count
            });
        }

        List<Tag>? requestedTags = null;
        if (request.Patch.TagIds is not null)
        {
            var requestedTagIds = request.Patch.TagIds.Distinct().ToList();
            requestedTags = await tags.GetByIdsAsync(requestedTagIds, cancellationToken);
            if (requestedTags.Count != requestedTagIds.Count)
            {
                return BadRequest("One or more tag IDs are invalid.");
            }
        }

        foreach (var @event in matchingEvents)
        {
            if (requestedTags is not null)
            {
                SetEventTags(@event, requestedTags);
            }

            var previousStatus = @event.Status;
            PatchEvent(@event, request.Patch);

            if (previousStatus != EventStatus.Suppressed &&
                @event.Status == EventStatus.Suppressed)
            {
                await eventRevisions.AddAsync(CreateSuppressionRevision(
                    @event,
                    previousStatus,
                    request.Patch.RevisionReason), cancellationToken);
            }
            else
            {
                await events.UpdateAsync(@event, cancellationToken);
            }
        }

        return NoContent();
    }

    [HttpGet("{eventId:guid}")]
    public async Task<ActionResult<EventDto>> GetById(Guid eventId, CancellationToken cancellationToken)
    {
        var @event = await events.GetById(eventId, cancellationToken);
        if (@event is null) return NotFound();
        return Ok(mapper.Map<EventDto>(@event));
    }

    [HttpGet]
    public async Task<ActionResult<List<EventDto>>> GetByIds([FromQuery] Guid[] ids)
    {
        var all = await events.GetByIds([.. ids]);

        return Ok(mapper.Map<List<EventDto>>(all));
    }

    [HttpGet("scraper/{scraperId:guid}")]
    public async Task<ActionResult<VenueDto>> GetByScraperId(
        [FromRoute] Guid scraperId,
        [FromQuery] DateTimeOffset? startDate,
        [FromQuery] DateTimeOffset? endDate,
        CancellationToken cancellationToken)
    {
        var list = await events.GetByScraperIdAsync(scraperId, startDate, endDate, cancellationToken);

        return Ok(mapper.Map<IEnumerable<EventDto>>(list));
    }

    [HttpGet("pending")]
    public async Task<ActionResult<IEnumerable<PendingEventReviewDto>>> GetPendingReview(
        [FromQuery] EventStatus status = EventStatus.Pending,
        [FromQuery] DateTimeOffset? startDate = null,
        [FromQuery] DateTimeOffset? endDate = null,
        [FromQuery] Guid? scraperId = null,
        CancellationToken cancellationToken = default)
    {
        var pendingEvents = await events.GetByStatus(
            status,
            startDate,
            endDate,
            scraperId,
            cancellationToken);

        var reviewList = new List<PendingEventReviewDto>();

        foreach (var pending in pendingEvents)
        {
            // Define a window around the event date to check for updates/drift (e.g., +/- 1 day)
            var eventDate = pending.StartUtc.Date;
            var startDateWindow = eventDate.AddDays(-1);
            var endDateWindow = eventDate.AddDays(1);

            var matches = await events.GetPotentialMatches(
                startDateWindow,
                endDateWindow,
                pending,
                cancellationToken);

            if (status == EventStatus.Published)
            {
                matches = matches
                    .Where(match => match.Id.CompareTo(pending.Id) > 0)
                    .ToList();
            }

            reviewList.Add(new PendingEventReviewDto
            {
                PendingEvent = mapper.Map<EventDto>(pending),
                PotentialMatches = mapper.Map<IEnumerable<EventDto>>(matches),
                ScraperId = pending.ScraperDefinitionId
            });
        }

        return Ok(reviewList);
    }

    [HttpGet("potentially-removed")]
    public async Task<ActionResult<IEnumerable<PotentiallyRemovedEventDto>>> GetPotentiallyRemoved(
        CancellationToken cancellationToken)
    {
        var absences = await events.GetPotentiallyRemoved(cancellationToken);

        return Ok(absences.Select(absence => new PotentiallyRemovedEventDto(
            mapper.Map<EventDto>(absence.Event),
            absence.Event.ScraperDefinitionId,
            absence.Event.Scraper.Name,
            absence.LastSeenUtc,
            absence.AttemptsSinceSeen)));
    }

    [HttpGet("pending/{eventId}")]
    public async Task<ActionResult<PendingEventReviewDto>> GetPendingReview(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        // Fetch the raw pending events
        var pending = await events.GetById(eventId, cancellationToken);

        if (pending is null) return NotFound();

        // Define a window around the event date to check for updates/drift (e.g., +/- 1 day)
        var eventDate = pending.StartUtc.Date;
        var startDateWindow = eventDate.AddDays(-1);
        var endDateWindow = eventDate.AddDays(1);

        // Fetch matching published events within that timeframe
        var matches = await events.GetPotentialMatches(
            startDateWindow,
            endDateWindow,
            pending,
            cancellationToken);

        return Ok(new PendingEventReviewDto
        {
            PendingEvent = mapper.Map<EventDto>(pending),
            PotentialMatches = mapper.Map<IEnumerable<EventDto>>(matches)
        });
    }

    [HttpPost("{pendingId}/supersede")]
    public async Task<ActionResult> SupersedeAndPublish(
        [FromRoute] Guid pendingId,
        [FromQuery(Name = "existingId")] Guid[] existingIds,
        CancellationToken cancellationToken)
    {
        var pending = await events.GetById(pendingId, cancellationToken);
        var existing = await events.GetByIds([.. existingIds], cancellationToken);

        if (pending is null || existing.Count == 0)
            return NotFound();

        pending.Status = EventStatus.Published;
        pending.StatusAtUtc = DateTimeOffset.UtcNow;
        pending.UpdatedAtUtc = DateTimeOffset.UtcNow;

        foreach (var e in existing)
        {
            e.Status = EventStatus.Suppressed;
            e.StatusAtUtc = DateTime.UtcNow;

            await eventRevisions.AddAsync(new EventRevision
            {
                Id = Guid.NewGuid(),
                EventId = e.Id,
                AttemptHistoryId = null,
                RawEventId = null,
                RelatedId = pending.Id,
                Reason = EventRevisionReason.Superseded,
                ChangedAtUtc = DateTimeOffset.UtcNow,
                ChangedFieldsJson = null
            }, cancellationToken);
        }

        return NoContent();
    }

    [HttpPatch("{eventId:guid}")]
    [Authorize]
    public async Task<ActionResult> UpdateEvent(
        [FromRoute] Guid eventId,
        [FromBody] PatchEventRequest request,
        CancellationToken ct)
    {
        var @event = await events.GetById(eventId, ct);

        if (@event is not null)
        {
            if (request.TagIds is not null)
            {
                var requestedTagIds = request.TagIds.Distinct().ToList();
                var requestedTags = await tags.GetByIdsAsync(requestedTagIds, ct);
                if (requestedTags.Count != requestedTagIds.Count)
                {
                    return BadRequest("One or more tag IDs are invalid.");
                }

                SetEventTags(@event, requestedTags);
            }

            var previousStatus = @event.Status;
            PatchEvent(@event, request);

            if (previousStatus != EventStatus.Suppressed &&
                @event.Status == EventStatus.Suppressed)
            {
                await eventRevisions.AddAsync(CreateSuppressionRevision(
                    @event,
                    previousStatus,
                    request.RevisionReason), ct);
            }
            else
            {
                await events.UpdateAsync(@event, ct);
            }
        }

        return NoContent();
    }

    [HttpPatch]
    [Authorize]
    public async Task<ActionResult> UpdateEvents(
        [FromBody] PatchEventsRequest request,
        CancellationToken ct)
    {
        List<Tag>? requestedTags = null;
        if (request.Patch.TagIds is not null)
        {
            var requestedTagIds = request.Patch.TagIds.Distinct().ToList();
            requestedTags = await tags.GetByIdsAsync(requestedTagIds, ct);
            if (requestedTags.Count != requestedTagIds.Count)
            {
                return BadRequest("One or more tag IDs are invalid.");
            }
        }

        var all = await events.GetByIds(request.Ids, ct);

        foreach (var @event in all)
        {
            if (requestedTags is not null)
            {
                SetEventTags(@event, requestedTags);
            }

            var previousStatus = @event.Status;
            PatchEvent(@event, request.Patch);

            if (previousStatus != EventStatus.Suppressed &&
                @event.Status == EventStatus.Suppressed)
            {
                await eventRevisions.AddAsync(CreateSuppressionRevision(
                    @event,
                    previousStatus,
                    request.Patch.RevisionReason), ct);
            }
            else
            {
                await events.UpdateAsync(@event, ct);
            }
        }

        return NoContent();
    }

    private static void SetEventTags(Event e, IEnumerable<Tag> tags)
    {
        e.EventTags.Clear();
        foreach (var tag in tags)
        {
            e.EventTags.Add(new EventTag
            {
                EventId = e.Id,
                TagId = tag.Id
            });
        }
    }

    private static void PatchEvent(Event e, PatchEventRequest request)
    {
        if (request.CategoryId is not null && request.CategoryId != Guid.Empty)
        {
            e.CategoryId = request.CategoryId;
        }
        else if (request.ClearCategory)
        {
            e.CategoryId = null;
        }

        if (request.EventGroupId is Guid eventGroupId)
        {
            e.EventGroupId = eventGroupId;
        }
        else if (request.ClearEventGroup)
        {
            e.EventGroupId = null;
        }

        if (request.Status is EventStatus status)
        {
            e.Status = status;
            e.StatusAtUtc = DateTimeOffset.UtcNow;
        }

        if (request.RequiresReview is not null)
        {
            e.RequiresReview = request.RequiresReview.Value;
            e.RequiresReviewAtUtc = DateTimeOffset.UtcNow;
        }
    }

    private static EventRevision CreateSuppressionRevision(
        Event @event,
        EventStatus previousStatus,
        EventRevisionReason? reason) =>
        new()
        {
            Id = Guid.NewGuid(),
            EventId = @event.Id,
            Reason = reason ?? EventRevisionReason.Disable,
            ChangedAtUtc = DateTimeOffset.UtcNow,
            ChangedFieldsJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                status = new
                {
                    from = previousStatus.ToString(),
                    to = EventStatus.Suppressed.ToString()
                }
            })
        };
}
