using Tendril.Core.Domain;

namespace Tendril.Api.Dtos;

public class AdminEventResponse : PagedResponse<AdminEventDto>
{
    public List<Guid> CategoryIds { get; set; } = [];
    public List<Guid> VenueIds { get; set; } = [];
}
