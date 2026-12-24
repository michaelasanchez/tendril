import cn from 'classnames';
import { differenceInDays, format, startOfDay } from 'date-fns';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Card, Col, Form, Nav, Row, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router';
import { CategoriesApi } from '../../api/categories';
import { EventsApi } from '../../api/events';
import { ScrapersApi } from '../../api/scrapers';
import { SquareButton as Button } from '../../components/button';
import { FormDate, FormSelect } from '../../components/form';
import { Icon } from '../../components/Icon';
import { ReviewEventCard } from '../../events';
import { AllEventsTab } from './event-review/AllEventsTab';
import { PotentiallyRemovedEventsTab } from './event-review/PotentiallyRemovedEventsTab';
import { pageStyles } from '../../styles';
import type {
  Category,
  Event,
  EventStatus,
  Guid,
  PendingEventReviewDto,
  ScraperDefinition,
} from '../../types/api';
import styles from './EventReviewPage.module.css';

interface EventFilter {
  from: string | null;
  scraperId: Guid | null;
  conflictsOnly: boolean;
  hidePublished: boolean;
}

export const EventReviewPage: React.FC = () => {
  // Use the updated TypeScript interface name representing the new C# DTO wrapper
  const [reviewPayloads, setReviewPayloads] = useState<PendingEventReviewDto[]>(
    [],
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [scrapers, setScrapers] = useState<ScraperDefinition[]>([]);
  const [loadingStatus, setLoadingStatus] = useState<EventStatus | null>(null);
  const [initializedStatuses, setInitializedStatuses] = useState<
    Partial<Record<EventStatus, boolean>>
  >({});
  const [removedTabStatus, setRemovedTabStatus] = useState({
    loading: false,
    count: 0,
    initialized: false,
  });
  const [selectedKeepByReview, setSelectedKeepByReview] = useState<
    Record<Guid, Guid>
  >({});
  const [activeTab, setActiveTab] = useState<
    'events' | 'pending' | 'published' | 'removed'
  >('events');

  const [filter, setFilter] = useState<EventFilter>({
    from: format(new Date(), 'yyyy-MM-dd'),
    scraperId: null,
    conflictsOnly: false,
    hidePublished: false,
  });

  const navigate = useNavigate();
  const handleRemovedTabStatusChange = useCallback(
    (loading: boolean, count: number, initialized: boolean) => {
      setRemovedTabStatus({ loading, count, initialized });
    },
    [],
  );

  const filteredReviewPayloads = useMemo(
    () =>
      reviewPayloads.filter(({ pendingEvent, potentialMatches, scraperId }) => {
        const startDate = pendingEvent.startDateTime ?? pendingEvent.startDate;

        return (
          (activeTab !== 'published' || (potentialMatches?.length ?? 0) > 0) &&
          (!filter.from ||
            (startDate &&
              startOfDay(new Date(startDate)) >= new Date(filter.from))) &&
          (!filter.scraperId || scraperId === filter.scraperId) &&
          (!filter.conflictsOnly || (potentialMatches?.length ?? 0) > 0) &&
          (activeTab === 'published' ||
            !filter.hidePublished ||
            pendingEvent.status !== 'Published')
        );
      }),
    [reviewPayloads, filter, activeTab],
  );

  const conflictCount = reviewPayloads.filter(
    ({ potentialMatches }) => (potentialMatches?.length ?? 0) > 0,
  ).length;
  const publishedCount = reviewPayloads.filter(
    ({ pendingEvent }) => pendingEvent.status === 'Published',
  ).length;

  const loadData = useCallback(async (status: EventStatus, signal?: AbortSignal) => {
    setLoadingStatus(status);
    setReviewPayloads([]);
    setSelectedKeepByReview({});
    try {
      const [reviewData, categoriesData, scrapersData] = await Promise.all([
        EventsApi.getReview(status, signal),
        CategoriesApi.getAll(signal),
        ScrapersApi.getAll(signal),
      ]);
      setReviewPayloads(reviewData);
      setInitializedStatuses((current) => ({ ...current, [status]: true }));
      setSelectedKeepByReview({});
      setCategories(
        categoriesData.sort((a, b) => a.name.localeCompare(b.name)),
      );
      setScrapers(scrapersData);
    } catch (e) {
      if (!signal?.aborted) {
        console.error('Failed to sync review portal', e);
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingStatus(null);
      }
    }
  }, []);

  const reloadReviewEvents = useCallback(
    async (eventIds: Guid[], signal?: AbortSignal) => {
      try {
        const updatedEvents = await Promise.all(
          [...new Set(eventIds)].map((eventId) =>
            EventsApi.getById(eventId, signal),
          ),
        );
        const updatedById = new Map(
          updatedEvents.map((event) => [event.id, event]),
        );
        setReviewPayloads((prev) =>
          prev.map((review) => ({
            ...review,
            pendingEvent:
              updatedById.get(review.pendingEvent.id) ?? review.pendingEvent,
            potentialMatches: review.potentialMatches.map(
              (match) => updatedById.get(match.id) ?? match,
            ),
          })),
        );
      } catch (e) {
        console.error('Failed to reload reviewed events', e);
      }
    },
    [],
  );

  const reloadEvent = useCallback(
    (eventId: Guid, signal?: AbortSignal) =>
      reloadReviewEvents([eventId], signal),
    [reloadReviewEvents],
  );

  useEffect(() => {
    if (activeTab === 'events') return;
    if (activeTab === 'removed') {
      return () => {
        setRemovedTabStatus((current) => ({ ...current, loading: false }));
      };
    }

    const controller = new AbortController();
    loadData(
      activeTab === 'published' ? 'Published' : 'Pending',
      controller.signal,
    );
    return () => {
      controller.abort();
      const status = activeTab === 'published' ? 'Published' : 'Pending';
      setLoadingStatus((current) => (current === status ? null : current));
    };
  }, [activeTab, loadData]);

  return (
    <section className="container-fluid py-4">
      <div className={pageStyles.pageHeader}>
        <h2>
          Event Review
        </h2>
        {(activeTab === 'pending' || activeTab === 'published') && (
          <div className="d-flex gap-3">
            <FormSelect
              inline
              label="Scraper"
              value={filter.scraperId ?? ''}
              onChange={(scraperId) => setFilter((f) => ({ ...f, scraperId }))}
              options={[
                { value: '', label: '' },
                ...scrapers.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />
            <FormDate
              inline
              label="From"
              value={filter.from ?? ''}
              onChange={(from) => setFilter((f) => ({ ...f, from }))}
            />
          </div>
        )}
      </div>

      <Nav
        variant="tabs"
        activeKey={activeTab}
        onSelect={(key) => {
          if (
            key === 'events' ||
            key === 'pending' ||
            key === 'published' ||
            key === 'removed'
          ) {
            setActiveTab(key);
            if (key === 'published') {
              setFilter((current) => ({ ...current, from: null }));
            } else if (key === 'pending') {
              setFilter((current) => ({
                ...current,
                from: current.from ?? format(new Date(), 'yyyy-MM-dd'),
              }));
            }
          }
        }}
        className="mb-3"
      >
        <Nav.Item>
          <Nav.Link eventKey="events">All events</Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="pending">
            Pending review
            {loadingStatus === 'Pending' ? (
              <Spinner animation="border" size="sm" className="ms-2" />
            ) : initializedStatuses.Pending ? (
              ` (${reviewPayloads.length})`
            ) : null}
          </Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="published">
            Published duplicates
            {loadingStatus === 'Published' ? (
              <Spinner animation="border" size="sm" className="ms-2" />
            ) : initializedStatuses.Published ? (
              ` (${conflictCount})`
            ) : null}
          </Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="removed">
            Potentially removed
            {removedTabStatus.loading ? (
              <Spinner animation="border" size="sm" className="ms-2" />
            ) : removedTabStatus.initialized ? (
              ` (${removedTabStatus.count})`
            ) : null}
          </Nav.Link>
        </Nav.Item>
      </Nav>

      {activeTab === 'events' ? (
        <AllEventsTab />
      ) : activeTab === 'removed' ? (
        <PotentiallyRemovedEventsTab
          scrapers={scrapers}
          onStatusChange={handleRemovedTabStatusChange}
        />
      ) : (
        <>
      <Card className={styles.reviewControls}>
        <Card.Body>
          <div className={styles.reviewControlsHeader}>
            <div>
              <h3>Review filters</h3>
              <p>Focus the queue on events that need a closer look.</p>
            </div>
            <div className={styles.reviewCounts} aria-live="polite">
              <span>
                <strong>{filteredReviewPayloads.length}</strong> shown
              </span>
              <span>
                <strong>{conflictCount}</strong> conflicts
              </span>
              <span>
                <strong>{publishedCount}</strong> published
              </span>
            </div>
          </div>
          {activeTab === 'pending' && <div className={styles.reviewToggles}>
            <Form.Check
              id="event-review-conflicts-only"
              type="switch"
              label="Only show events with conflicts"
              checked={filter.conflictsOnly}
              onChange={(event) =>
                setFilter((current) => ({
                  ...current,
                  conflictsOnly: event.target.checked,
                }))
              }
            />
            <Form.Check
              id="event-review-hide-published"
              type="switch"
              label="Hide published events"
              checked={filter.hidePublished}
              onChange={(event) =>
                setFilter((current) => ({
                  ...current,
                  hidePublished: event.target.checked,
                }))
              }
            />
          </div>}
        </Card.Body>
      </Card>

      <div className="d-flex flex-column gap-4">
        {loadingStatus !==
          (activeTab === 'published' ? 'Published' : 'Pending') &&
          filteredReviewPayloads.length === 0 && (
          <div className={styles.emptyState} role="status">
            No events match the current review filters.
          </div>
        )}
        {filteredReviewPayloads.map(
          ({ pendingEvent, potentialMatches, scraperId }) => {
            const hasConflict = potentialMatches && potentialMatches.length > 0;
            const isPending = pendingEvent.status === 'Pending';
            const isSuppressed = pendingEvent.status === 'Suppressed';
            const selectedKeepId = selectedKeepByReview[pendingEvent.id];
            const reviewEvents = [pendingEvent, ...potentialMatches];
            const requiresKeepSelection =
              hasConflict &&
              (activeTab !== 'pending' || reviewEvents.length > 2);
            const selectedKeepEvent = reviewEvents.find(
              (event) => event.id === selectedKeepId,
            );
            const categoryTarget = selectedKeepEvent ?? pendingEvent;

            const resolvePendingAction = async (
              action: 'publish' | 'replace' | 'reject',
            ) => {
              try {
                if (action === 'replace') {
                  await EventsApi.supersedeAndPublish(
                    pendingEvent.id,
                    potentialMatches.map((match) => match.id),
                  );
                  await reloadReviewEvents(reviewEvents.map((event) => event.id));
                  return;
                }

                await EventsApi.patch(pendingEvent.id, {
                  status: action === 'publish' ? 'Published' : 'Suppressed',
                });
                await reloadReviewEvents(reviewEvents.map((event) => event.id));
              } catch (error) {
                console.error('Failed to resolve duplicate review', error);
              }
            };

            const resolveSelectedEvent = async () => {
              if (!selectedKeepEvent) return;

              try {
                if (
                  activeTab === 'pending' &&
                  selectedKeepEvent.id === pendingEvent.id
                ) {
                  await EventsApi.supersedeAndPublish(
                    pendingEvent.id,
                    potentialMatches.map((match) => match.id),
                  );
                } else {
                  await EventsApi.patchMany(
                    reviewEvents
                      .filter((event) => event.id !== selectedKeepEvent.id)
                      .map((event) => event.id),
                    { status: 'Suppressed' },
                  );
                }
              } catch (error) {
                console.error('Failed to resolve duplicate review', error);
              } finally {
                await reloadReviewEvents(reviewEvents.map((event) => event.id));
              }
            };

            return (
              <div
                key={pendingEvent.id}
                className={cn(styles.reviewRowGroup, {
                  [styles.conflictDetected]: hasConflict,
                })}
              >
                {hasConflict && (
                  <div className={styles.conflictHeader}>
                    <Icon name="warning" />
                    {activeTab === 'published'
                      ? 'Potential duplicate: both events are published'
                      : 'Conflict Identified: This looks like an update to an existing live event'}
                  </div>
                )}

                <Row className="g-3 align-items-stretch">
                  {/* Left Side: The Raw Incoming Scraped Event */}
                  <Col lg={hasConflict ? 6 : 12}>
                    <div
                      className={cn(styles.reviewChoice, {
                        [styles.selectedReviewChoice]:
                          selectedKeepId === pendingEvent.id,
                      })}
                    >
                      <div className="d-flex gap-1 align-items-center">
                        <Badge
                          bg={
                            isPending
                              ? 'warning'
                              : isSuppressed
                                ? 'danger'
                                : 'success'
                          }
                          text={isPending ? 'dark' : 'light'}
                          className={styles.statusBadge}
                        >
                          {activeTab === 'published'
                            ? 'PUBLISHED DUPLICATE'
                            : isPending
                            ? 'INCOMING PENDING'
                            : isSuppressed
                              ? 'SUPPRESSED'
                              : 'PUBLISHED'}{' '}
                          (From:{' '}
                          {scrapers.find((s) => s.id === scraperId)?.name ??
                            'Unknown Scraper'}
                          )
                        </Badge>
                        {requiresKeepSelection && (
                          <Button
                            size="sm"
                            variant={
                              selectedKeepId === pendingEvent.id
                                ? 'success'
                                : 'outline-success'
                            }
                            aria-pressed={selectedKeepId === pendingEvent.id}
                            onClick={() =>
                              setSelectedKeepByReview((current) => ({
                                ...current,
                                [pendingEvent.id]: pendingEvent.id,
                              }))
                            }
                          >
                            {selectedKeepId === pendingEvent.id
                              ? 'Selected to keep'
                              : 'Keep this event'}
                          </Button>
                        )}
                        <Button
                          size="xxs"
                          variant={
                            isPending
                              ? 'outline-warning'
                              : isSuppressed
                                ? 'outline-danger'
                                : 'outline-success'
                          }
                          onClick={() =>
                            navigate(`/admin/scrapers/${scraperId}/output`)
                          }
                        >
                          <Icon name="external" />
                        </Button>
                      </div>
                      <ReviewEventCard e={pendingEvent} />
                      <div>
                        <small>
                          <strong>Scraped:</strong>{' '}
                          {format(
                            pendingEvent.scrapedAtUtc,
                            'MM-dd-yy h:mm:ss',
                          )}
                        </small>
                      </div>
                    </div>
                  </Col>

                  {/* Right Side: The Existing Published Candidate Event(s) */}
                  {hasConflict && (
                    <Col lg={6}>
                      <div className="d-flex flex-column gap-2 h-100 justify-content-center">
                        {potentialMatches.map((existingEvent) => (
                          <React.Fragment key={existingEvent.id}>
                            <div
                              className={cn(styles.reviewChoice, {
                                [styles.selectedReviewChoice]:
                                  selectedKeepId === existingEvent.id,
                              })}
                            >
                              <Badge
                                bg={
                                  existingEvent.status === 'Suppressed'
                                    ? 'danger'
                                    : 'success'
                                }
                                className={styles.statusBadge}
                              >
                                {existingEvent.status === 'Suppressed'
                                  ? 'SUPPRESSED (ID: '
                                  : 'LIVE PUBLISHED (ID: '}
                                {existingEvent.id.substring(0, 5)})
                              </Badge>
                              {requiresKeepSelection && (
                                <Button
                                  size="sm"
                                  variant={
                                    selectedKeepId === existingEvent.id
                                      ? 'success'
                                      : 'outline-success'
                                  }
                                  aria-pressed={
                                    selectedKeepId === existingEvent.id
                                  }
                                  onClick={() =>
                                    setSelectedKeepByReview((current) => ({
                                      ...current,
                                      [pendingEvent.id]: existingEvent.id,
                                    }))
                                  }
                                >
                                  {selectedKeepId === existingEvent.id
                                    ? 'Selected to keep'
                                    : 'Keep this event'}
                                </Button>
                              )}
                              <ReviewEventCard e={existingEvent} />
                            </div>
                            <div>
                              <small>
                                <strong>Scraped:</strong>{' '}
                                {format(
                                  existingEvent.scrapedAtUtc,
                                  'MM-dd-yy h:mm:ss',
                                )}
                                <div>
                                  {pendingEvent.scrapedAtUtc >
                                  existingEvent.scrapedAtUtc
                                    ? `${differenceInDays(
                                        pendingEvent.scrapedAtUtc,
                                        existingEvent.scrapedAtUtc,
                                      )} day(s) earlier`
                                    : `${differenceInDays(
                                        existingEvent.scrapedAtUtc,
                                        pendingEvent.scrapedAtUtc,
                                      )} day(s) later`}
                                </div>
                              </small>
                            </div>
                          </React.Fragment>
                        ))}
                      </div>
                    </Col>
                  )}
                </Row>

                {hasConflict && (
                  <div className={styles.conflictComparisons}>
                    {potentialMatches.map((existingEvent) => (
                      <div
                        key={existingEvent.id}
                        className={styles.eventComparison}
                      >
                        <strong className={styles.comparisonHeading}>
                          Compared with “{existingEvent.title}” [
                          {existingEvent.status}]
                        </strong>
                        <div className={styles.comparisonFields}>
                          {compareReviewFields(pendingEvent, existingEvent).map(
                            (comparison) => (
                              <div
                                key={comparison.label}
                                className={styles.comparisonField}
                                data-different={!comparison.matches}
                              >
                                <span className={styles.comparisonLabel}>
                                  {comparison.label}
                                </span>
                                <strong>
                                  {comparison.matches ? 'Matches' : 'Different'}
                                </strong>
                                {!comparison.matches && (
                                  <div className={styles.comparisonValues}>
                                    <span title={comparison.incoming}>
                                      {activeTab === 'published'
                                        ? pendingEvent.title
                                        : 'Incoming'}: {comparison.incoming}
                                    </span>
                                    <span title={comparison.existing}>
                                      {activeTab === 'published'
                                        ? existingEvent.title
                                        : 'Existing'}: {comparison.existing}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ),
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Universal Action Toolbar positioned cleanly underneath the cards */}
                <div className="d-flex justify-content-between align-items-center mt-3 pt-2 gap-2 border-top border-secondary">
                  {(!requiresKeepSelection || selectedKeepEvent) && (
                    <div style={{ width: '200px' }}>
                      <FormSelect
                        value={
                          categories?.find(
                            (c) => c.name === categoryTarget.categoryName,
                          )?.id ?? ''
                        }
                        options={[
                          { value: '', label: 'Select Category' },
                          ...categories.map((c) => ({
                            value: c.id,
                            label: c.name,
                          })),
                        ]}
                        onChange={(val) =>
                          EventsApi.patch(categoryTarget.id, {
                            categoryId: val,
                          }).then(() => reloadEvent(categoryTarget.id))
                        }
                      />
                    </div>
                  )}

                  <div className="d-flex gap-2">
                    {requiresKeepSelection ? (
                      <>
                        <Button
                          className="btn-success"
                          disabled={!selectedKeepEvent}
                          onClick={() => void resolveSelectedEvent()}
                        >
                          <Icon name="publish" />{' '}
                          {selectedKeepEvent
                            ? `Keep "${selectedKeepEvent.title}"`
                            : 'Select an event to keep'}
                        </Button>
                        {activeTab === 'pending' && (
                          <Button
                            className="btn-secondary"
                            onClick={() =>
                              void resolvePendingAction('reject')
                            }
                          >
                            <Icon name="archive" /> Reject incoming event
                          </Button>
                        )}
                      </>
                    ) : hasConflict ? (
                      <>
                        <Button
                          className="btn-success"
                          onClick={() => void resolvePendingAction('publish')}
                        >
                          <Icon name="publish" /> Approve &amp; Publish New
                        </Button>
                        <Button
                          className="btn-info"
                          onClick={() => void resolvePendingAction('replace')}
                        >
                          <Icon name="merge" /> Replace
                        </Button>
                        <Button
                          className="btn-secondary"
                          onClick={() => void resolvePendingAction('reject')}
                        >
                          <Icon name="archive" /> Archive / Reject
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          className="btn-success"
                          onClick={() =>
                            EventsApi.patch(pendingEvent.id, {
                              status: 'Published',
                            }).then(() => reloadEvent(pendingEvent.id))
                          }
                        >
                          <Icon name="publish" /> Approve & Publish New
                        </Button>
                        <Button
                          className="btn-secondary"
                          onClick={() =>
                            EventsApi.patch(pendingEvent.id, {
                              status: 'Suppressed',
                            }).then(() => reloadEvent(pendingEvent.id))
                          }
                        >
                          <Icon name="archive" /> Archive / Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          },
        )}
      </div>
        </>
      )}
    </section>
  );
};

export default EventReviewPage;

function compareReviewFields(incoming: Event, existing: Event) {
  const comparisons = [
    {
      label: 'Title',
      incoming: incoming.title || '(empty)',
      existing: existing.title || '(empty)',
    },
    {
      label: 'Start time',
      incoming: formatReviewStart(incoming),
      existing: formatReviewStart(existing),
    },
    {
      label: 'Description',
      incoming: incoming.description || '(empty)',
      existing: existing.description || '(empty)',
    },
    {
      label: 'Category',
      incoming: incoming.categoryName || '(none)',
      existing: existing.categoryName || '(none)',
    },
  ];

  return comparisons.map((comparison) => ({
    ...comparison,
    matches:
      comparison.label === 'Description'
        ? normalizeReviewValue(comparison.incoming) ===
          normalizeReviewValue(comparison.existing)
        : normalizeReviewValue(comparison.incoming).toLocaleLowerCase() ===
          normalizeReviewValue(comparison.existing).toLocaleLowerCase(),
  }));
}

function normalizeReviewValue(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function formatReviewStart(event: Event) {
  const value = event.showStartTime
    ? (event.startDateTime ?? event.startDate)
    : (event.startDate ?? event.startDateTime);
  if (!value) return '(not set)';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return format(
    date,
    event.showStartTime ? 'MMM d, yyyy h:mm aa' : 'MMM d, yyyy',
  );
}
