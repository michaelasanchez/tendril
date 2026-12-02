using Tendril.Core.Domain.Enums;

namespace Tendril.Api.Dtos;

public record EventAdminFilterRequest
{
    public string? Title { get; init; }
    public EventStatus? Status { get; init; }
    public Guid? ScraperId { get; init; }
    public Guid? CategoryId { get; init; }
    public bool Uncategorized { get; init; }
    public DateTimeOffset? StartDate { get; init; }
    public DateTimeOffset? EndDate { get; init; }
}
