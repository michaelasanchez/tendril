using Microsoft.EntityFrameworkCore;
using Tendril.Core.Domain.Entities;
using Tendril.Core.Interfaces.Repositories;

namespace Tendril.Data.Repositories;

public class CategoryRepository(TendrilDbContext db) : ICategoryRepository
{
    public async Task<List<Category>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        return await db.Categories
            .AsNoTracking()
            .ToListAsync(cancellationToken);
    }

    public async Task<Dictionary<Guid, int>> GetEventCountsAsync(
        CancellationToken cancellationToken = default)
    {
        return await db.Events
            .Where(x => x.CategoryId != null)
            .GroupBy(x => x.CategoryId!.Value)
            .Select(group => new { CategoryId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(x => x.CategoryId, x => x.Count, cancellationToken);
    }

    public async Task<Category?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await db.Categories
            .FirstOrDefaultAsync(v => v.Id == id, cancellationToken);
    }

    public async Task AddAsync(Category category, CancellationToken cancellationToken = default)
    {
        db.Categories.Add(category);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task UpdateAsync(Category category, CancellationToken cancellationToken = default)
    {
        db.Categories.Update(category);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task DeleteAsync(Category category, CancellationToken cancellationToken = default)
    {
        var children = await db.Categories
            .Where(x => x.ParentId == category.Id)
            .ToListAsync(cancellationToken);

        foreach (var child in children)
        {
            child.ParentId = null;
        }

        db.Categories.Remove(category);
        await db.SaveChangesAsync(cancellationToken);
    }
}
