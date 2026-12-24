using Tendril.Core.Domain;
using Tendril.Core.Domain.Entities;
using Tendril.Core.Domain.Enums;
using Tendril.Core.Domain.Filters;

namespace Tendril.Core.Interfaces.Repositories;

public interface IEventRepository
{
    Task<PagedResponse<Event>> GetPublished(EventFilter filter, int? limit, Guid? cursor, CancellationToken ct = default);
    Task<PagedResponse<Event>> GetAll(
        EventFilter filter,
        int? limit,
        Guid? cursor,
        CancellationToken ct = default);
    Task<List<Event>> GetByFilter(EventFilter filter, CancellationToken ct = default);
    Task<Event?> GetById(Guid eventId, CancellationToken ct = default);
    Task<List<Event>> GetByIds(List<Guid> eventIds, CancellationToken ct = default);
    Task<List<Event>> GetByScraperIdAsync(Guid id, DateTimeOffset? startDate, DateTimeOffset? endDate, CancellationToken ct = default);
    Task<List<Event>> GetByStatus(
        EventStatus status,
        DateTimeOffset? startDate,
        DateTimeOffset? endDate,
        Guid? scraperId,
        CancellationToken ct = default);
    Task<List<EventAbsence>> GetPotentiallyRemoved(CancellationToken ct = default);
    Task<List<Event>> GetPotentialMatches(DateTime startWindow, DateTime endWindow, Event pendingEvent, CancellationToken ct = default);
    Task AddAsync(Event ev, CancellationToken ct = default);
    Task UpdateAsync(Event ev, CancellationToken ct = default);
    Task DeleteAsync(Event ev, CancellationToken ct = default);
    Task<Event?> Find(Event mappedEvent, CancellationToken ct = default);
}
