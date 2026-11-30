using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Tendril.Api.Dtos;
using Tendril.Core.Domain.Entities;
using Tendril.Core.Interfaces.Repositories;

namespace Tendril.Api.Controllers;

[ApiController]
[Route("scheduled-task-runs")]
[Authorize]
public sealed class ScheduledTaskRunsController(IScheduledTaskRunRepository runs) : ControllerBase
{
    [HttpGet("recent")]
    public async Task<ActionResult<IReadOnlyList<ScheduledTaskRunDto>>> GetRecent(
        [FromQuery] int limit = 30,
        [FromQuery] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        var result = await runs.GetRecentPageAsync(
            Math.Clamp(limit, 1, 100),
            Math.Max(0, offset),
            cancellationToken);

        return Ok(result.Select(ToDto).ToList());
    }

    [HttpGet("{runId:guid}")]
    public async Task<ActionResult<ScheduledTaskRunDto>> GetById(
        Guid runId,
        CancellationToken cancellationToken)
    {
        var run = await runs.GetByIdWithAttemptsAsync(runId, cancellationToken);
        return run is null ? NotFound() : Ok(ToDto(run));
    }

    private static ScheduledTaskRunDto ToDto(ScheduledTaskRun run) => new(
        run.Id,
        run.ScheduledTaskId,
        run.ScheduledTask.Name,
        run.Status.ToString(),
        run.StartTimeUtc,
        run.EndTimeUtc,
        run.RetryCount,
        run.AttemptHistories.Count,
        run.AttemptHistories.Count(attempt => attempt.Status == AttemptStatus.Succeeded),
        run.AttemptHistories.Count(attempt => attempt.Status == AttemptStatus.Warning),
        run.AttemptHistories.Count(attempt => attempt.Status == AttemptStatus.Failed),
        run.AttemptHistories.Count(attempt => attempt.Status == AttemptStatus.Running),
        run.AttemptHistories
            .OrderBy(attempt => attempt.StartTimeUtc)
            .Select(attempt => new ScheduledTaskRunAttemptDto(
                attempt.Id,
                attempt.ScraperDefinitionId,
                attempt.ScraperDefinition.Name,
                attempt.Status,
                attempt.StartTimeUtc,
                attempt.ErrorMessage == "Running..." ? null : attempt.EndTimeUtc,
                attempt.Extracted,
                attempt.Mapped,
                attempt.Created,
                attempt.Updated,
                attempt.Skipped,
                attempt.Errored,
                attempt.ErrorMessage == "Running..." ? null : attempt.ErrorMessage))
            .ToList());
}