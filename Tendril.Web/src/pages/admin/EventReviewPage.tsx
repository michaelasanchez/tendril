import cn from 'classnames';
import { differenceInDays, format, startOfDay } from 'date-fns';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Card, Col, Form, Nav, Row, Spinner, Tab } from 'react-bootstrap';
import { useNavigate } from 'react-router';
import { CategoriesApi } from '../../api/categories';
import { EventsApi, type EventReviewFilter } from '../../api/events';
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
  to: string | null;
  scraperId: Guid | null;
  conflictsOnly: boolean;
  hidePublished: boolean;
}

export const EventReviewPage: React.FC = () => {
  // Use the updated TypeScript interface name representing the new C# DTO wrapper
  const [reviewPayloadsByStatus, setReviewPayloadsByStatus] = useState<
    Partial<Record<EventStatus, PendingEventReviewDto[]>>
  >({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [scrapers, setScrapers] = useState<ScraperDefinition[]>([]);
  const [loadingStatus, setLoadingStatus] = useState<EventStatus | null>(null);
  const [initializedStatuses, setInitializedStatuses] = useState<
    Partial<Record<EventStatus, boolean>>
  >({});
  const [loadedReviewFilterByStatus, setLoadedReviewFilterByStatus] = useState<
    Partial<Record<EventStatus, string>>
  >({});
  const [removedTabStatus, setRemovedTabStatus] = useState({
    loading: false,
    count: 0,
    initialized: false,
  });
  const [selectedKeepByReview, setSelectedKeepByReview] = useState<
    Record<Guid, Guid>
  >({});
  const [selectedComparisonMatchByReview, setSelectedComparisonMatchByReview] = useState<
    Record<Guid, Guid>
  >({});
  const [activeTab, setActiveTab] = useState<
    'events' | 'pending' | 'published' | 'removed'
  >('events');

  const [filter, setFilter] = useState<EventFilter>({
    from: format(new Date(), 'yyyy-MM-dd'),
    to: null,
    scraperId: null,
    conflictsOnly: false,
    hidePublished: false,
  });
  const reviewFilterKey = [
    filter.from ?? '',
    filter.to ?? '',
    filter.scraperId ?? '',
  ].join('|');
  const reviewRequestFilter: EventReviewFilter = {
    startDate: filter.from || undefined,
    endDate: filter.to || undefined,
    scraperId: filter.scraperId ?? undefined,
  };
  const reviewPayloads =
    reviewPayloadsByStatus[activeTab === 'published' ? 'Published' : 'Pending'] ??
    [];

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
          (!filter.to ||
            (startDate &&
              startOfDay(new Date(startDate)) <= new Date(filter.to))) &&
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

  const loadData = useCallback(
    async (
      status: EventStatus,
      requestFilter: EventReviewFilter,
      requestFilterKey: string,
      signal?: AbortSignal,
    ) => {
      setLoadingStatus(status);
      setReviewPayloadsByStatus((current) => ({ ...current, [status]: [] }));
      try {
        const reviewData = await EventsApi.getReview(status, requestFilter, signal);
        setReviewPayloadsByStatus((current) => ({
          ...current,
          [status]: reviewData,
        }));
        setInitializedStatuses((current) => ({ ...current, [status]: true }));
        setLoadedReviewFilterByStatus((current) => ({
          ...current,
          [status]: requestFilterKey,
        }));
      } catch (e) {
        if (!signal?.aborted) {
          console.error('Failed to sync review portal', e);
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingStatus(null);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      CategoriesApi.getAll(controller.signal),
      ScrapersApi.getAll(controller.signal),
    ])
      .then(([categoriesData, scrapersData]) => {
        setCategories(categoriesData.sort((a, b) => a.name.localeCompare(b.name)));
        setScrapers(scrapersData);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('Failed to load event review filters', error);
        }
      });
    return () => controller.abort();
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
        setReviewPayloadsByStatus((current) => {
          const next = { ...current };
          for (const status of ['Pending', 'Published'] as const) {
            next[status] = current[status]?.map((payload) => ({
              ...payload,
              pendingEvent:
                updatedById.get(payload.pendingEvent.id) ?? payload.pendingEvent,
              potentialMatches: payload.potentialMatches.map(
                (event) => updatedById.get(event.id) ?? event,
              ),
            }));
          }
          return next;
        });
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

    const status = activeTab === 'published' ? 'Published' : 'Pending';
    if (loadedReviewFilterByStatus[status] === reviewFilterKey) return;

    const controller = new AbortController();
    loadData(status, reviewRequestFilter, reviewFilterKey, controller.signal);
    return () => {
      controller.abort();
      setLoadingStatus((current) => (current === status ? null : current));
    };
  }, [
    activeTab,
    filter.from,
    filter.to,
    filter.scraperId,
    loadedReviewFilterByStatus,
    reviewFilterKey,
    loadData,
  ]);

  return (
    <section className={cn('container-fluid py-4', styles.page)}>
      <div className={cn(pageStyles.pageHeader, styles.reviewPageHeader)}>
        <h2>
          Event Review
        </h2>
        <div className={styles.headerFilters}>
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
            <FormDate
              inline
              label="To"
              value={filter.to ?? ''}
              onChange={(to) => setFilter((f) => ({ ...f, to }))}
            />
        </div>
      </div>

      <Tab.Container
        activeKey={activeTab}
        mountOnEnter
        unmountOnExit={false}
        onSelect={(key) => {
          if (
            key === 'events' ||
            key === 'pending' ||
            key === 'published' ||
            key === 'removed'
          ) {
            setActiveTab(key);
            if (key === 'pending') {
              setFilter((current) => ({
                ...current,
                from: current.from ?? format(new Date(), 'yyyy-MM-dd'),
              }));
            }
          }
        }}
      >
        <Nav variant="tabs" className={cn('mb-3', styles.reviewTabs)}>
        <Nav.Item>
          <Nav.Link eventKey="events">All events</Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="pending">
            Pending review
            {loadingStatus === 'Pending' ? (
              <Spinner animation="border" size="sm" className="ms-2" />
            ) : initializedStatuses.Pending ? (
              ` (${reviewPayloadsByStatus.Pending?.length ?? 0})`
            ) : null}
          </Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="published">
            Published duplicates
            {loadingStatus === 'Published' ? (
              <Spinner animation="border" size="sm" className="ms-2" />
            ) : initializedStatuses.Published ? (
              ` (${reviewPayloadsByStatus.Published?.filter(
                ({ potentialMatches }) => potentialMatches.length > 0,
              ).length ?? 0})`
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

        <Tab.Content>
          <Tab.Pane eventKey="events">
            <AllEventsTab
              sharedFilter={{
                scraperId: filter.scraperId,
                startDate: filter.from,
                endDate: filter.to,
              }}
            />
          </Tab.Pane>
          <Tab.Pane eventKey="removed">
            <PotentiallyRemovedEventsTab
              scrapers={scrapers}
              sharedFilter={{
                scraperId: filter.scraperId,
                startDate: filter.from,
                endDate: filter.to,
              }}
              onStatusChange={handleRemovedTabStatusChange}
            />
          </Tab.Pane>
          <Tab.Pane
            eventKey={activeTab === 'published' ? 'published' : 'pending'}
          >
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
            const selectedComparisonMatchId =
              selectedComparisonMatchByReview[pendingEvent.id] ??
              potentialMatches[0]?.id;

            const resolvePendingAction = async (
              action: 'publish' | 'replace' | 'reject',
            ) => {
              try {
                if (action === 'replace') {
                  await EventsApi.supersedeAndPublish(
                    pendingEvent.id,
                    potentialMatches.map((match) => match.id),
                  );
                } else {
                  await EventsApi.patch(pendingEvent.id, {
                    status: action === 'publish' ? 'Published' : 'Suppressed',
                  });
                }
                await loadData(
                  activeTab === 'published' ? 'Published' : 'Pending',
                  reviewRequestFilter,
                  reviewFilterKey,
                );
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
                await loadData(
                  activeTab === 'published' ? 'Published' : 'Pending',
                  reviewRequestFilter,
                  reviewFilterKey,
                );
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

                {potentialMatches.length > 1 && (
                  <Form.Group className={styles.mobileComparisonSelector}>
                    <Form.Label htmlFor={`compare-event-${pendingEvent.id}`}>
                      Compare with
                    </Form.Label>
                    <Form.Select
                      id={`compare-event-${pendingEvent.id}`}
                      value={selectedComparisonMatchId}
                      onChange={(event) =>
                        setSelectedComparisonMatchByReview((current) => ({
                          ...current,
                          [pendingEvent.id]: event.target.value,
                        }))
                      }
                    >
                      {potentialMatches.map((existingEvent) => (
                        <option key={existingEvent.id} value={existingEvent.id}>
                          {existingEvent.title}
                        </option>
                      ))}
                    </Form.Select>
                  </Form.Group>
                )}

                <Row className="g-3 align-items-stretch">
                  {/* Left Side: The Raw Incoming Scraped Event */}
                  <Col
                    lg={hasConflict ? 6 : 12}
                    className={styles.mobileCandidate}
                  >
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
                          <div
                            key={existingEvent.id}
                            className={styles.candidateItem}
                            data-mobile-active={selectedComparisonMatchId === existingEvent.id}
                          >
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
                          </div>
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
                        data-mobile-active={selectedComparisonMatchId === existingEvent.id}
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
                <div className={styles.reviewActions}>
                  {(!requiresKeepSelection || selectedKeepEvent) && (
                    <div className={styles.categorySelect}>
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
          </Tab.Pane>
        </Tab.Content>
      </Tab.Container>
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
