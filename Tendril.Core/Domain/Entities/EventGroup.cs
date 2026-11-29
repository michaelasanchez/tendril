namespace Tendril.Core.Domain.Entities;

public class EventGroup
{
    public Guid Id { get; set; }
    public string? Name { get; set; }

    public ICollection<Event> Events { get; set; } = [];
}
