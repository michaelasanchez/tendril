import type {
    AdminEventResponse,
  Event,
  EventResponse,
  EventRevisionReason,
  EventStatus,
  Guid,
  PendingEventReviewDto,
  PotentiallyRemovedEvent,
} from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface PatchEventRequest {
  categoryId?: Guid | null;
  clearCategory?: boolean;
  eventGroupId?: Guid;
  clearEventGroup?: boolean;
  tagIds?: Guid[];
  status?: EventStatus;
  revisionReason?: EventRevisionReason;
  requiresReview?: boolean;
}

export interface EventAdminFilter {
  title?: string;
  status?: EventStatus;
  scraperId?: Guid;
  categoryId?: Guid;
  uncategorized?: boolean;
  startDate?: string;
  endDate?: string;
}

export interface PatchEventsRequest {
  ids: Guid[];
  patch: PatchEventRequest;
}

export interface EventFilter {
  title?: string;
  startDate?: string;
  endDate?: string;
  categoryIds?: Guid[];
  venueIds?: Guid[];
}

export interface EventReviewFilter {
  startDate?: string;
  endDate?: string;
  scraperId?: Guid;
}

export const EventsApi = {
  search(
    filter: EventFilter | null,
    cursor: Guid | null,
    signal?: AbortSignal,
  ): Promise<EventResponse> {
    const params = new URLSearchParams();

    if (!!filter?.title) {
      params.append('title', filter.title);
    }

    if (!!filter?.startDate) {
      params.append('startDate', filter.startDate);
    }

    if (!!filter?.endDate) {
      params.append('endDate', filter.endDate);
    }

    filter?.categoryIds?.forEach((c) => params.append('category', c));
    filter?.venueIds?.forEach((v) => params.append('venue', v));

    if (!!cursor) {
      params.append('cursor', cursor);
    }

    const queryString = !!params.size ? `?${params.toString()}` : '';

    return apiGet(`/events/search${queryString}`, signal);
  },

  getById(eventId: Guid, signal?: AbortSignal): Promise<Event> {
    return apiGet(`/events/${eventId}`, signal);
  },

  getAll(
    filter: EventAdminFilter = {},
    limit = 50,
    cursor: Guid | null = null,
    signal?: AbortSignal,
  ): Promise<AdminEventResponse> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.append('cursor', cursor);
    if (filter.title) params.append('title', filter.title);
    if (filter.status) params.append('status', filter.status);
    if (filter.scraperId) params.append('scraperId', filter.scraperId);
    if (filter.categoryId) params.append('categoryId', filter.categoryId);
    if (filter.uncategorized) params.append('uncategorized', 'true');
    if (filter.startDate) params.append('startDate', filter.startDate);
    if (filter.endDate) params.append('endDate', filter.endDate);
    return apiGet(`/events/all?${params.toString()}`, signal);
  },

  getByIds(ids: Guid[], signal?: AbortSignal): Promise<Event[]> {
    return apiGet(`/events?ids=${ids.join(',')}`, signal);
  },

  getByScraperId(scraperId: Guid): Promise<Event[]> {
    return apiGet(`/events/scraper/${scraperId}`);
  },

  getPending(signal?: AbortSignal): Promise<PendingEventReviewDto[]> {
    return apiGet('/events/pending', signal);
  },

  getReview(
    status: EventStatus = 'Pending',
    filter: EventReviewFilter = {},
    signal?: AbortSignal,
  ): Promise<PendingEventReviewDto[]> {
    const params = new URLSearchParams({ status });
    if (filter.startDate) params.set('startDate', filter.startDate);
    if (filter.endDate) params.set('endDate', filter.endDate);
    if (filter.scraperId) params.set('scraperId', filter.scraperId);
    return apiGet(`/events/pending?${params.toString()}`, signal);
  },

  getPotentiallyRemoved(signal?: AbortSignal): Promise<PotentiallyRemovedEvent[]> {
    return apiGet('/events/potentially-removed', signal);
  },

  getPendingById(
    evendId: Guid,
    signal?: AbortSignal,
  ): Promise<PendingEventReviewDto> {
    return apiGet(`/events/pending/${evendId}`, signal);
  },

  supersedeAndPublish(
    pendingId: Guid,
    existingIds: Guid[],
    signal?: AbortSignal,
  ): Promise<void> {
    return apiPost(
      `/events/${pendingId}/supersede?existingId=${existingIds.join('&existingId=')}`,
      null,
      signal,
    );
  },

  patch(eventId: Guid, request: PatchEventRequest): Promise<void> {
    return apiPatch(`/events/${eventId}`, request);
  },

  patchMany(ids: Guid[], patch: PatchEventRequest): Promise<void> {
    return apiPatch(`/events`, { ids, patch });
  },

  patchAllMatching(
    filter: EventAdminFilter,
    patch: PatchEventRequest,
    expectedCount: number,
  ): Promise<void> {
    return apiPatch('/events/all', { filter, patch, expectedCount });
  },
};
