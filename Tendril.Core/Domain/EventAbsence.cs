using Tendril.Core.Domain.Entities;

namespace Tendril.Core.Domain;

public sealed record EventAbsence(
    Event Event,
    DateTimeOffset LastSeenUtc,
    int AttemptsSinceSeen);
