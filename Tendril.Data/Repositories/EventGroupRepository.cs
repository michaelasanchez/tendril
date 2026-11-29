using Microsoft.EntityFrameworkCore;
using Tendril.Core.Domain.Entities;
using Tendril.Core.Interfaces.Repositories;

namespace Tendril.Data.Repositories;

public class EventGroupRepository(TendrilDbContext db) : IEventGroupRepository
{
    public async Task<List<EventGroup>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await db.EventGroups
            .AsNoTracking()
            .ToListAsync(cancellationToken);
    }

    public async Task<EventGroup?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await db.EventGroups
            .FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
    }

    public async Task AddAsync(EventGroup eventGroup, CancellationToken cancellationToken = default)
    {
        db.EventGroups.Add(eventGroup);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task UpdateAsync(EventGroup eventGroup, CancellationToken cancellationToken = default)
    {
        db.EventGroups.Update(eventGroup);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task DeleteAsync(EventGroup eventGroup, CancellationToken cancellationToken = default)
    {
        db.EventGroups.Remove(eventGroup);
        await db.SaveChangesAsync(cancellationToken);
    }
}
