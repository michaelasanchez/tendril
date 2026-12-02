namespace Tendril.Api.Dtos;

public record PatchEventsByFilterRequest
{
    public EventAdminFilterRequest Filter { get; init; } = new();
    public PatchEventRequest Patch { get; init; } = new();
    public int ExpectedCount { get; init; }
}
