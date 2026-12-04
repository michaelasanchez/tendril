import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { CategoriesApi } from '../../../api/categories';
import { EventGroupsApi } from '../../../api/eventGroups';
import {
  EventsApi,
  type EventAdminFilter,
  type PatchEventRequest,
} from '../../../api/events';
import { ScrapersApi } from '../../../api/scrapers';
import { TagApi } from '../../../api/tags';
import { EventViewer } from '../../../events/EventViewer';
import type {
  AdminEvent,
  Category,
  EventGroup,
  EventStatus,
  Guid,
  ScraperDefinition,
  Tag,
} from '../../../types/api';

const pageSize = 50;

const hasFilters = (filter: EventAdminFilter) =>
  Object.values(filter).some((value) => value !== undefined && value !== '');

export const AllEventsTab: React.FC = () => {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [eventGroups, setEventGroups] = useState<EventGroup[]>([]);
  const [scrapers, setScrapers] = useState<ScraperDefinition[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [nextCursor, setNextCursor] = useState<Guid | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [draftFilter, setDraftFilter] = useState<EventAdminFilter>({});
  const [appliedFilter, setAppliedFilter] = useState<EventAdminFilter>({});
  const [bulkAction, setBulkAction] = useState('');
  const [showBulkConfirmation, setShowBulkConfirmation] = useState(false);
  const [applyingBulkAction, setApplyingBulkAction] = useState(false);
  const loadedCursors = useRef<(Guid | null)[]>([null]);
  const appliedFilterRef = useRef<EventAdminFilter>({});

  const loadEvents = useCallback(async () => {
    setError(false);
    try {
      const currentCursors = loadedCursors.current;
      const pages: AdminEvent[][] = [];
      let pageResponse = null as Awaited<
        ReturnType<typeof EventsApi.getAll>
      > | null;

      for (const cursor of currentCursors) {
        pageResponse = await EventsApi.getAll(
          appliedFilterRef.current,
          pageSize,
          cursor,
        );
        pages.push(pageResponse.items);
        if (!pageResponse.hasNextPage) break;
      }

      if (pageResponse) {
        loadedCursors.current = currentCursors.slice(0, pages.length);
        setEvents(pages.flat());
        setTotalCount(pageResponse.totalCount);
        setHasNextPage(pageResponse.hasNextPage);
        setNextCursor(pageResponse.nextCursor);
      }
    } catch (loadError) {
      console.error('Failed to reload filtered events', loadError);
      setError(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    Promise.all([
      EventsApi.getAll({}, pageSize, null, controller.signal),
      CategoriesApi.getAll(controller.signal),
      EventGroupsApi.getAll(controller.signal),
      ScrapersApi.getAll(controller.signal),
      TagApi.getAll(controller.signal),
    ])
      .then(
        ([eventData, categoryData, eventGroupData, scraperData, tagData]) => {
          setEvents(eventData.items);
          setHasNextPage(eventData.hasNextPage);
          setNextCursor(eventData.nextCursor);
          setTotalCount(eventData.totalCount);
          loadedCursors.current = [null];
          setCategories(categoryData);
          setEventGroups(eventGroupData);
          setScrapers(scraperData);
          setTags(tagData.sort((a, b) => a.name.localeCompare(b.name)));
        },
      )
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          console.error('Failed to load event viewer data', loadError);
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const applyFilter = async () => {
    const normalizedFilter = Object.fromEntries(
      Object.entries(draftFilter).filter(
        ([, value]) => value !== undefined && value !== '',
      ),
    ) as EventAdminFilter;
    appliedFilterRef.current = normalizedFilter;
    loadedCursors.current = [null];
    setAppliedFilter(normalizedFilter);
    setBulkAction('');
    setShowBulkConfirmation(false);
    setLoading(true);
    setError(false);
    setEvents([]);
    setNextCursor(null);
    setHasNextPage(false);
    try {
      const page = await EventsApi.getAll(normalizedFilter, pageSize);
      setEvents(page.items);
      setHasNextPage(page.hasNextPage);
      setNextCursor(page.nextCursor);
      setTotalCount(page.totalCount);
    } catch (loadError) {
      console.error('Failed to load filtered events', loadError);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!hasNextPage || !nextCursor || loadingMore) return;

    setLoadingMore(true);
    setError(false);
    try {
      const page = await EventsApi.getAll(appliedFilter, pageSize, nextCursor);
      setEvents((current) => [...current, ...page.items]);
      loadedCursors.current = [...loadedCursors.current, nextCursor];
      setHasNextPage(page.hasNextPage);
      setNextCursor(page.nextCursor);
      setTotalCount(page.totalCount);
    } catch (loadError) {
      console.error('Failed to load more filtered events', loadError);
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const applyAllMatchingAction = async () => {
    if (!bulkAction || !hasFilters(appliedFilter) || applyingBulkAction) return;

    let patch: PatchEventRequest;
    if (bulkAction.startsWith('category:')) {
      const categoryId = bulkAction.slice('category:'.length);
      patch = categoryId ? { categoryId } : { clearCategory: true };
    } else if (bulkAction.startsWith('status:')) {
      patch = { status: bulkAction.slice('status:'.length) as EventStatus };
    } else {
      patch = { requiresReview: bulkAction === 'review:on' };
    }

    setApplyingBulkAction(true);
    setError(false);
    try {
      await EventsApi.patchAllMatching(appliedFilter, patch, totalCount);
      setShowBulkConfirmation(false);
      await loadEvents();
    } catch (bulkError) {
      console.error('Failed to update all matching events', bulkError);
      setError(true);
    } finally {
      setApplyingBulkAction(false);
    }
  };

  const updateDraftFilter = <K extends keyof EventAdminFilter>(
    key: K,
    value: EventAdminFilter[K] | '',
  ) => {
    setDraftFilter((current) => ({
      ...current,
      [key]: value === '' ? undefined : value,
    }));
  };

  const filterIsApplied = hasFilters(appliedFilter);

  if (loading && events.length === 0) {
    return (
      <div className="py-4 text-center">
        <Spinner animation="border" role="status" />
        <span className="visually-hidden">Loading events</span>
      </div>
    );
  }

  return (
    <>
      <Form
        className="d-flex flex-wrap align-items-end gap-3 mb-3"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          void applyFilter();
        }}
      >
        <Form.Group>
          <Form.Label htmlFor="all-events-title">Title contains</Form.Label>
          <Form.Control
            id="all-events-title"
            value={draftFilter.title ?? ''}
            onChange={(event) => updateDraftFilter('title', event.target.value)}
          />
        </Form.Group>
        <Form.Group>
          <Form.Label htmlFor="all-events-status">Status</Form.Label>
          <Form.Select
            id="all-events-status"
            value={draftFilter.status ?? ''}
            onChange={(event) =>
              updateDraftFilter(
                'status',
                event.target.value as EventStatus | '',
              )
            }
          >
            <option value="">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Published">Published</option>
            <option value="Suppressed">Archived</option>
          </Form.Select>
        </Form.Group>
        <Form.Group>
          <Form.Label htmlFor="all-events-scraper">Scraper</Form.Label>
          <Form.Select
            id="all-events-scraper"
            value={draftFilter.scraperId ?? ''}
            onChange={(event) =>
              updateDraftFilter('scraperId', event.target.value)
            }
          >
            <option value="">All scrapers</option>
            {scrapers.map((scraper) => (
              <option key={scraper.id} value={scraper.id}>
                {scraper.name}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        <Form.Group>
          <Form.Label htmlFor="all-events-category">Category</Form.Label>
          <Form.Select
            id="all-events-category"
            value={
              draftFilter.uncategorized
                ? '__uncategorized__'
                : (draftFilter.categoryId ?? '')
            }
            onChange={(event) => {
              const value = event.target.value;
              setDraftFilter((current) => ({
                ...current,
                categoryId:
                  value && value !== '__uncategorized__' ? value : undefined,
                uncategorized: value === '__uncategorized__' || undefined,
              }));
            }}
          >
            <option value="">All categories</option>
            <option value="__uncategorized__">Uncategorized</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Form.Select>
        </Form.Group>
        <Form.Group>
          <Form.Label htmlFor="all-events-start-date">
            Start date from
          </Form.Label>
          <Form.Control
            id="all-events-start-date"
            type="date"
            value={draftFilter.startDate ?? ''}
            onChange={(event) =>
              updateDraftFilter('startDate', event.target.value)
            }
          />
        </Form.Group>
        <Form.Group>
          <Form.Label htmlFor="all-events-end-date">Start date to</Form.Label>
          <Form.Control
            id="all-events-end-date"
            type="date"
            value={draftFilter.endDate ?? ''}
            onChange={(event) =>
              updateDraftFilter('endDate', event.target.value)
            }
          />
        </Form.Group>
        <Button type="submit" variant="primary" disabled={loading}>
          {loading ? 'Loading...' : 'Apply filters'}
        </Button>
      </Form>

      {error && (
        <div className="alert alert-danger" role="alert">
          Could not complete the event operation. Refresh the filtered list and
          try again.
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <span className="text-muted">
          Showing {events.length} of {totalCount} matching events
        </span>
        <Button
          variant="outline-secondary"
          disabled={loading}
          onClick={() => void loadEvents()}
        >
          Refresh filtered list
        </Button>
        <Form.Select
          aria-label="Bulk edit all matching events"
          value={bulkAction}
          disabled={!filterIsApplied || totalCount === 0}
          onChange={(event) => setBulkAction(event.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="">Choose bulk edit...</option>
          <optgroup label="Category">
            <option value="category:">Clear category</option>
            {categories.map((category) => (
              <option key={category.id} value={`category:${category.id}`}>
                Set category: {category.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Status">
            <option value="status:Pending">Set pending</option>
            <option value="status:Published">Publish</option>
            <option value="status:Suppressed">Archive</option>
          </optgroup>
          <optgroup label="Review flag">
            <option value="review:on">Flag for review</option>
            <option value="review:off">Clear review flag</option>
          </optgroup>
        </Form.Select>
        <Button
          variant="outline-danger"
          disabled={!filterIsApplied || !bulkAction || totalCount === 0}
          onClick={() => setShowBulkConfirmation(true)}
        >
          Apply to all matching
        </Button>
      </div>

      {loading ? (
        <div className="py-3 text-center">
          <Spinner animation="border" size="sm" role="status" />
          <span className="visually-hidden">Loading events</span>
        </div>
      ) : events.length === 0 ? (
        <div className="py-4 text-center text-muted">
          No events match these filters.
        </div>
      ) : (
        <EventViewer
          events={events}
          categories={categories}
          eventGroups={eventGroups}
          tags={tags}
          loadingEventGroups={false}
          loadEvents={loadEvents}
        />
      )}

      {hasNextPage && (
        <div className="py-4 text-center">
          <Button
            variant="primary"
            onClick={() => void loadMore()}
            disabled={loadingMore}
          >
            {loadingMore ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Loading...
              </>
            ) : (
              `Load next ${pageSize} events`
            )}
          </Button>
        </div>
      )}

      <Modal
        show={showBulkConfirmation}
        centered
        onHide={() => {
          if (!applyingBulkAction) setShowBulkConfirmation(false);
        }}
      >
        <Modal.Header closeButton={!applyingBulkAction}>
          <Modal.Title>Update all matching events?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          This will apply the selected change to all {totalCount} events
          matching the current filters, not only the {events.length} loaded
          events. The server will verify that the match count has not changed
          before applying the update.
        </Modal.Body>
        <Modal.Footer>
          <Button
            disabled={applyingBulkAction}
            onClick={() => setShowBulkConfirmation(false)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={applyingBulkAction}
            onClick={() => void applyAllMatchingAction()}
          >
            {applyingBulkAction ? 'Applying...' : `Update ${totalCount} events`}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
};
