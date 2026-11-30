import type { ScheduledTaskRun } from '../types/api';
import { apiGet } from './client';

export const ScheduledTaskRunsApi = {
  getRecent(
    limit = 30,
    offset = 0,
    signal?: AbortSignal,
  ): Promise<ScheduledTaskRun[]> {
    const query = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    return apiGet(`/scheduled-task-runs/recent?${query}`, signal);
  },

  getById(runId: string, signal?: AbortSignal): Promise<ScheduledTaskRun> {
    return apiGet(`/scheduled-task-runs/${runId}`, signal);
  },
};
