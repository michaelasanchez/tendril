using Tendril.Core.Domain.Enums;

namespace Tendril.Api.Dtos;

public record PatchEventRequest
{
    public Guid? CategoryId { get; set; }
    public bool ClearCategory { get; set; }
    public Guid? EventGroupId { get; set; }
    public bool ClearEventGroup { get; set; }
    public List<Guid>? TagIds { get; set; }
    public EventStatus? Status { get; set; } = null;
    public EventRevisionReason? RevisionReason { get; set; } = null;
    public bool? RequiresReview { get; set; } = null;
};