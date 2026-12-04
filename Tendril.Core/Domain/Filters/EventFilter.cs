using Tendril.Core.Domain.Enums;

namespace Tendril.Core.Domain.Filters;

public class EventFilter
{
    public DateTimeOffset? StartDate { get; set; }
    public DateTimeOffset? EndDate { get; set; }
    public string? Title { get; set; }
    public List<Guid>? CategoryIds { get; set; }
    public List<Guid>? VenueIds { get; set; }
    public EventStatus? Status { get; set; }
    public Guid? ScraperId { get; set; }
    public Guid? CategoryId { get; set; }
    public bool Uncategorized { get; set; }
}
