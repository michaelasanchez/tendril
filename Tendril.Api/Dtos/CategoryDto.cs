namespace Tendril.Api.Dtos;

public record CategoryDto(
    Guid Id,
    string Name,
    string Description,
    Guid? ParentId = null,
    int EventCount = 0
);