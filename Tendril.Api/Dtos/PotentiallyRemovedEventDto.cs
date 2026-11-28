namespace Tendril.Api.Dtos;

/// <summary>Describes a published event missing from one or more successful scraper attempts.</summary>
public sealed record PotentiallyRemovedEventDto(
    EventDto Event,
    Guid ScraperId,
    string ScraperName,
    DateTimeOffset LastSeenUtc,
    int AttemptsSinceSeen);
