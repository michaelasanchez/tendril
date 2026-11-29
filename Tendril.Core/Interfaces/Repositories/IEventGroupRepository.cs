using Tendril.Core.Domain.Entities;

namespace Tendril.Core.Interfaces.Repositories;

public interface IEventGroupRepository
{
    Task<List<EventGroup>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<EventGroup?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task AddAsync(EventGroup eventGroup, CancellationToken cancellationToken = default);
    Task UpdateAsync(EventGroup eventGroup, CancellationToken cancellationToken = default);
    Task DeleteAsync(EventGroup eventGroup, CancellationToken cancellationToken = default);
}
