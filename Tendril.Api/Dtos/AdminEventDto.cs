namespace Tendril.Api.Dtos;

public record AdminEventDto : EventDto
{
    public Guid? ScraperId { get; set; }
    public string? ScraperName { get; set; }
}