import type { EventGroup, Guid } from '../types/api';
import { apiGet, apiPost, apiPut } from './client';

export interface CreateEventGroupRequest {
  name: string;
}

export const EventGroupsApi = {
  getAll(signal?: AbortSignal): Promise<EventGroup[]> {
    return apiGet('/event-groups', signal);
  },

  create(request: CreateEventGroupRequest): Promise<EventGroup> {
    return apiPost('/event-groups', request);
  },

  update(id: Guid, name: string): Promise<void> {
    return apiPut(`/event-groups/${id}`, { id, name });
  },
};
