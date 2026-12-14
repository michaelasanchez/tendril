import { format, startOfDay } from 'date-fns';
import React, { useCallback, useEffect, useState } from 'react';
import { Form, Spinner, Table } from 'react-bootstrap';
import { useNavigate } from 'react-router';
import { EventsApi } from '../../../api/events';
import { SquareButton as Button } from '../../../components/button';
import { Icon } from '../../../components/Icon';
import type {
  EventRevisionReason,
  Guid,
  PotentiallyRemovedEvent,
  ScraperDefinition,
} from '../../../types/api';

interface PotentiallyRemovedEventsTabProps {
  scrapers: ScraperDefinition[];
  sharedFilter: {
    scraperId: Guid | null;
    startDate: string | null;
    endDate: string | null;
  };
  onStatusChange: (
    loading: boolean,
    count: number,
    initialized: boolean,
  ) => void;
}

export const PotentiallyRemovedEventsTab: React.FC<
  PotentiallyRemovedEventsTabProps
> = ({ scrapers, sharedFilter, onStatusChange }) => {
  const [events, setEvents] = useState<PotentiallyRemovedEvent[]>([]);
  const [updatingEventId, setUpdatingEventId] = useState<Guid | null>(null);
  const [minimumAttempts, setMinimumAttempts] = useState(1);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState(false);
  const navigate = useNavigate();

  const loadEvents = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      setEvents(await EventsApi.getPotentiallyRemoved(signal));
      setInitialized(true);
    } catch (e) {
      if (!signal?.aborted) {
        console.error('Failed to load potentially removed events', e);
        setError(true);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadEvents(controller.signal);
    return () => controller.abort();
  }, [loadEvents]);

  const filteredEvents = events.filter((item) => {
    const eventDate = item.event.startDateTime ?? item.event.startDate;
    const start = eventDate ? startOfDay(new Date(eventDate)) : null;

    return (
      (!sharedFilter.startDate ||
        (start !== null && start >= startOfDay(new Date(sharedFilter.startDate)))) &&
      (!sharedFilter.endDate ||
        (start !== null && start <= startOfDay(new Date(sharedFilter.endDate)))) &&
      (!sharedFilter.scraperId || item.scraperId === sharedFilter.scraperId) &&
      item.attemptsSinceSeen >= minimumAttempts
    );
  });

  useEffect(() => {
    onStatusChange(loading, filteredEvents.length, initialized);
  }, [filteredEvents.length, initialized, loading, onStatusChange]);

  const archiveEvent = async (
    eventId: Guid,
    revisionReason: EventRevisionReason,
  ) => {
    setUpdatingEventId(eventId);
    setActionError(false);
    try {
      await EventsApi.patch(eventId, {
        status: 'Suppressed',
        revisionReason,
      });
      setEvents((current) =>
        current.filter((item) => item.event.id !== eventId),
      );
    } catch (e) {
      console.error('Failed to archive potentially removed event', e);
      setActionError(true);
    } finally {
      setUpdatingEventId(null);
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-3">
        <p className="mb-0">
          Only completed, non-empty attempts without mapping errors count as
          evidence that an event is missing. This is a review queue; events are
          not automatically changed or removed.
        </p>
        <div className="d-flex flex-wrap align-items-end gap-3">
          <Form.Group>
            <Form.Label htmlFor="removed-event-min-attempts">
              Minimum missed attempts
            </Form.Label>
            <Form.Control
              id="removed-event-min-attempts"
              type="number"
              min={1}
              step={1}
              value={minimumAttempts}
              onChange={(e) =>
                setMinimumAttempts(Math.max(1, Number(e.target.value) || 1))
              }
              style={{ width: '10rem' }}
            />
          </Form.Group>
          <Button
            variant="outline-secondary"
            onClick={() => loadEvents()}
            disabled={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="py-4 text-center">
          <Spinner animation="border" role="status" />
          <span className="visually-hidden">
            Loading potentially removed events
          </span>
        </div>
      ) : error ? (
        <div className="alert alert-danger" role="alert">
          Could not load potentially removed events. Try refreshing the list.
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="py-4 text-center text-muted" role="status">
          No events match the current filters.
        </div>
      ) : (
        <>
          {actionError && (
            <div className="alert alert-danger" role="alert">
              Could not update this event. Try again.
            </div>
          )}
          <Table responsive hover>
            <thead>
              <tr>
                <th>Event</th>
                <th>Event date</th>
                <th>Scraper</th>
                <th />
                <th>Last seen</th>
                <th className="text-end">Missed attempts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map((item) => {
                const date = item.event.startDateTime ?? item.event.startDate;

                return (
                  <tr key={item.event.id}>
                    <td>
                      {item.event.detailsUrl ? (
                        <a
                          href={item.event.detailsUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {item.event.title}
                        </a>
                      ) : (
                        item.event.title
                      )}
                    </td>
                    <td>
                      {date
                        ? formatEventDate(date, item.event.showStartTime)
                        : '—'}
                    </td>
                    <td>
                      <a
                        className="p-0 text-start"
                        onClick={() =>
                          navigate(`/admin/scrapers/${item.scraperId}/output`)
                        }
                      >
                        {item.scraperName}
                      </a>
                    </td>
                    <td>
                      <Button
                        variant="link"
                        className="p-0"
                        href={
                          scrapers.find((s) => s.id === item.scraperId)?.baseUrl
                        }
                        target="_blank"
                      >
                        <Icon name="external" />
                      </Button>
                    </td>
                    <td>
                      {format(
                        new Date(item.lastSeenUtc),
                        'MMM d, yyyy h:mm aa',
                      )}
                    </td>
                    <td className="text-end fw-semibold">
                      {item.attemptsSinceSeen}
                    </td>
                    <td className="text-nowrap">
                      <Button
                        size="sm"
                        variant="outline-secondary"
                        className="me-2"
                        disabled={updatingEventId !== null}
                        onClick={() =>
                          void archiveEvent(item.event.id, 'Disable')
                        }
                      >
                        {updatingEventId === item.event.id
                          ? 'Saving...'
                          : 'Archive'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline-danger"
                        disabled={updatingEventId !== null}
                        onClick={() =>
                          void archiveEvent(item.event.id, 'Cancelled')
                        }
                      >
                        {updatingEventId === item.event.id
                          ? 'Saving...'
                          : 'Mark cancelled'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </>
      )}
    </div>
  );
};

function formatEventDate(value: string, showTime: boolean) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, showTime ? 'MMM d, yyyy h:mm aa' : 'MMM d, yyyy');
}
