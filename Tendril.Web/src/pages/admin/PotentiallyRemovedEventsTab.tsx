import { format, startOfDay } from 'date-fns';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Form, Spinner, Table } from 'react-bootstrap';
import { useNavigate } from 'react-router';
import { EventsApi } from '../../api/events';
import type { PotentiallyRemovedEvent } from '../../types/api';

export const PotentiallyRemovedEventsTab: React.FC = () => {
  const [events, setEvents] = useState<PotentiallyRemovedEvent[]>([]);
  const [scraperId, setScraperId] = useState('');
  const [minimumAttempts, setMinimumAttempts] = useState(1);
  const [includePastEvents, setIncludePastEvents] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const navigate = useNavigate();

  const loadEvents = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      setEvents(await EventsApi.getPotentiallyRemoved(signal));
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

  const scraperOptions = useMemo(
    () =>
      [...new Map(events.map((item) => [item.scraperId, item.scraperName])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1])),
    [events],
  );

  const filteredEvents = events.filter(
    (item) => {
      const eventDate = item.event.startDateTime ?? item.event.startDate;
      const isUpcoming =
        !!eventDate &&
        startOfDay(new Date(eventDate)) >= startOfDay(new Date());

      return (
        (includePastEvents || isUpcoming) &&
        (!scraperId || item.scraperId === scraperId) &&
        item.attemptsSinceSeen >= minimumAttempts
      );
    },
  );

  return (
    <div>
      <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-3">
        <p className="mb-0">
          Only completed, non-empty attempts without mapping errors count as
          evidence that an event is missing. This is a review queue; events are
          not automatically changed or removed.
        </p>
        <div className="d-flex flex-wrap align-items-end gap-3">
          <Form.Check
            id="removed-event-include-past"
            type="switch"
            label="Include past events"
            checked={includePastEvents}
            onChange={(e) => setIncludePastEvents(e.target.checked)}
          />
          <Form.Group>
            <Form.Label htmlFor="removed-event-scraper">Scraper</Form.Label>
            <Form.Select
              id="removed-event-scraper"
              value={scraperId}
              onChange={(e) => setScraperId(e.target.value)}
            >
              <option value="">All scrapers</option>
              {scraperOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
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
          <span className="visually-hidden">Loading potentially removed events</span>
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
        <Table responsive hover>
          <thead>
            <tr>
              <th>Event</th>
              <th>Event date</th>
              <th>Scraper</th>
              <th>Last seen</th>
              <th className="text-end">Missed attempts</th>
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
                  <td>{date ? formatEventDate(date, item.event.showStartTime) : '—'}</td>
                  <td>
                    <Button
                      variant="link"
                      className="p-0 text-start"
                      onClick={() =>
                        navigate(`/admin/scrapers/${item.scraperId}/output`)
                      }
                    >
                      {item.scraperName}
                    </Button>
                  </td>
                  <td>
                    {format(new Date(item.lastSeenUtc), 'MMM d, yyyy h:mm aa')}
                  </td>
                  <td className="text-end fw-semibold">
                    {item.attemptsSinceSeen}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
};

function formatEventDate(value: string, showTime: boolean) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, showTime ? 'MMM d, yyyy h:mm aa' : 'MMM d, yyyy');
}
