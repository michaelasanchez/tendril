import cn from 'classnames';
import { format, startOfDay } from 'date-fns';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Card, Form, Modal } from 'react-bootstrap';
import { EventGroupsApi } from '../api/eventGroups';
import { EventsApi } from '../api/events';
import { TagApi } from '../api/tags';
import NoImage from '../assets/no-image.svg';
import { SquareButton as Button, SquareButton } from '../components/button';
import { FormCheck, FormSelect } from '../components/form';
import { FormDropdown } from '../components/form/FormDropdown';
import { Icon } from '../components/Icon';
import { cardStyles, pageStyles } from '../styles';
import type { Category, Event, EventGroup, Guid, Tag } from '../types/api';
import styles from './Tab.module.css';

interface Props {
  scraperId: Guid;
  categories: Category[];
  events: Event[];
  loadEvents: () => Promise<void>;
}

interface ShowStatus {
  past: boolean;
  pending: boolean;
  published: boolean;
  suppressed: boolean;
}

interface ShowCategory {
  [category: string]: boolean;
}

interface Show {
  status: ShowStatus;
  category: ShowCategory;
}

interface CategoryStats {
  [category: string]: number;
}

type StatusStats = { [key in keyof ShowStatus]: number };

interface Stats {
  total: StatusStats;
  category: CategoryStats;
}

const defaultStats = (): Stats => ({
  total: {
    past: 0,
    pending: 0,
    published: 0,
    suppressed: 0,
  },
  category: {},
});

const today = startOfDay(new Date());
const ungroupedFilterKey = '__ungrouped__';
const allEventGroupsFilterKey = '__all__';
const sameTagIds = (left: Guid[], right: Guid[]) =>
  left.length === right.length && left.every((id) => right.includes(id));

export const OutputTab: React.FC<Props> = ({
  scraperId,
  categories,
  events,
  loadEvents,
}) => {
  const [show, setShow] = useState<Show>({
    status: {
      past: false,
      pending: true,
      published: true,
      suppressed: false,
    },
    category: {},
  });
  const [stats, setStats] = useState<Stats>(defaultStats());
  const [selectedIds, setSelectedIds] = useState<Set<Guid>>(() => new Set());
  const [titleSearch, setTitleSearch] = useState('');
  const [eventGroupFilter, setEventGroupFilter] = useState(
    allEventGroupsFilterKey,
  );
  const [eventGroups, setEventGroups] = useState<EventGroup[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [eventTagDrafts, setEventTagDrafts] = useState<Record<Guid, Guid[]>>(
    {},
  );
  const [savingEventTags, setSavingEventTags] = useState<Set<Guid>>(
    () => new Set(),
  );
  const [loadingEventGroups, setLoadingEventGroups] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [createGroupError, setCreateGroupError] = useState<string | null>(null);
  const [showTagModal, setShowTagModal] = useState(false);
  const [tagIdsToAssign, setTagIdsToAssign] = useState<Guid[]>([]);
  const [assigningTags, setAssigningTags] = useState(false);
  const [assignTagsError, setAssignTagsError] = useState<string | null>(null);
  const eventRowRefs = useRef(new Map<Guid, HTMLDivElement>());

  useEffect(() => {
    if (scraperId !== 'new') {
      const stats = events.reduce((a, e) => {
        switch (e.status) {
          case 'Pending':
            a.total.pending++;
            break;
          case 'Published':
            a.total.published++;
            break;
          case 'Suppressed':
            a.total.suppressed++;
            break;
        }

        if (!!e.categoryName) {
          a.category[e.categoryName] ??= 0;
          a.category[e.categoryName]++;
        } else {
          a.category['None'] ??= 0;
          a.category['None']++;
        }
        return a;
      }, defaultStats());

      stats.total.past = events.filter(
        (e) => startOfDay(new Date(e.startDateTime ?? e.startDate!)) <= today,
      ).length;

      // Default category show to true
      const categories = Object.keys(stats.category).reduce((a, c) => {
        a[c] ??= true;
        return a;
      }, {} as ShowCategory);

      setStats(stats);
      setShow((current) => ({
        ...current,
        category: categories,
      }));
    }
  }, [events]);

  useEffect(() => {
    setSelectedIds(new Set());
    setEventGroupFilter(allEventGroupsFilterKey);
  }, [scraperId]);

  useEffect(() => {
    setEventTagDrafts(
      Object.fromEntries(events.map((event) => [event.id, event.tagIds ?? []])),
    );
  }, [events]);

  const availableEventGroups = useMemo(() => {
    const usedGroupIds = new Set(
      events.flatMap((event) =>
        event.eventGroupId ? [event.eventGroupId] : [],
      ),
    );

    return eventGroups.filter((group) => usedGroupIds.has(group.id));
  }, [events, eventGroups]);

  const eventGroupCounts = useMemo(
    () =>
      events.reduce(
        (counts, event) => {
          const key = event.eventGroupId ?? ungroupedFilterKey;
          counts[key] = (counts[key] ?? 0) + 1;
          return counts;
        },
        {} as Record<string, number>,
      ),
    [events],
  );

  const eventGroupFilterTitle =
    eventGroupFilter === allEventGroupsFilterKey
      ? 'All event groups'
      : eventGroupFilter === ungroupedFilterKey
        ? 'No group'
        : (availableEventGroups.find((group) => group.id === eventGroupFilter)
            ?.name ?? 'Selected group');

  const eventGroupFilterOptions = [
    {
      value: allEventGroupsFilterKey,
      label: `All events (${events.length})`,
      action: () => setEventGroupFilter(allEventGroupsFilterKey),
    },
    {
      value: ungroupedFilterKey,
      label: `No group (${eventGroupCounts[ungroupedFilterKey] ?? 0})`,
      action: () => setEventGroupFilter(ungroupedFilterKey),
    },
    ...availableEventGroups.map((group) => ({
      value: group.id,
      label: `${group.name ?? '(Unnamed group)'} (${eventGroupCounts[group.id] ?? 0})`,
      action: () => setEventGroupFilter(group.id),
    })),
  ];

  useEffect(() => {
    if (scraperId === 'new') {
      setEventGroups([]);
      setLoadingEventGroups(false);
      return;
    }

    const controller = new AbortController();
    setLoadingEventGroups(true);

    EventGroupsApi.getAll(controller.signal)
      .then(setEventGroups)
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error('Failed to load event groups', error);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingEventGroups(false);
        }
      });

    return () => controller.abort();
  }, [scraperId]);

  useEffect(() => {
    const controller = new AbortController();

    TagApi.getAll(controller.signal)
      .then((result) =>
        setTags(result.sort((a, b) => a.name.localeCompare(b.name))),
      )
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error('Failed to load tags', error);
        }
      });

    return () => controller.abort();
  }, []);

  const filteredEvents = useMemo(() => {
    let filtered: Event[] = [...events];

    if (!show.status.past) {
      filtered = filtered.filter(
        (e) => startOfDay(new Date(e.startDateTime ?? e.startDate!)) >= today,
      );
    }

    if (!show.status.pending) {
      filtered = filtered.filter((e) => e.status !== 'Pending');
    }

    if (!show.status.published) {
      filtered = filtered.filter((e) => e.status !== 'Published');
    }

    if (!show.status.suppressed) {
      filtered = filtered.filter((e) => e.status !== 'Suppressed');
    }

    const searchTerm = titleSearch.trim().toLowerCase();
    if (searchTerm) {
      filtered = filtered.filter((event) =>
        event.title.toLowerCase().includes(searchTerm),
      );
    }

    var categories = Object.keys(stats.category);

    categories.forEach((c) => {
      if (!show.category[c]) {
        filtered = filtered.filter((e) => e.categoryName !== c);
      }
    });

    if (eventGroupFilter === ungroupedFilterKey) {
      filtered = filtered.filter((event) => event.eventGroupId == null);
    } else if (eventGroupFilter !== allEventGroupsFilterKey) {
      filtered = filtered.filter(
        (event) => event.eventGroupId === eventGroupFilter,
      );
    }

    return filtered;
  }, [events, eventGroupFilter, show, titleSearch]);

  useEffect(() => {
    const visibleIds = new Set(filteredEvents.map((event) => event.id));
    setSelectedIds((current) => {
      const next = new Set([...current].filter((id) => visibleIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [filteredEvents]);

  const selectedEvents = events.filter((event) => selectedIds.has(event.id));
  const allVisibleSelected =
    filteredEvents.length > 0 &&
    filteredEvents.every((event) => selectedIds.has(event.id));
  const someVisibleSelected = filteredEvents.some((event) =>
    selectedIds.has(event.id),
  );

  const toggleEventSelection = (eventId: Guid) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
  };

  const toggleVisibleSelection = (selected: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      filteredEvents.forEach((event) => {
        if (selected) {
          next.add(event.id);
        } else {
          next.delete(event.id);
        }
      });
      return next;
    });
  };

  const applyBulkPatch = (patch: Parameters<typeof EventsApi.patchMany>[1]) =>
    EventsApi.patchMany(
      selectedEvents.map((event) => event.id),
      patch,
    ).then(loadEvents);

  const updateEventGroup = (eventId: Guid, groupId: string) =>
    EventsApi.patch(
      eventId,
      groupId ? { eventGroupId: groupId } : { clearEventGroup: true },
    ).then(loadEvents);

  const createGroupForSelection = async () => {
    const name = newGroupName.trim();
    if (!name || selectedEvents.length === 0 || creatingGroup) return;

    setCreatingGroup(true);
    setCreateGroupError(null);

    try {
      const eventGroup = await EventGroupsApi.create({ name });
      await EventsApi.patchMany(
        selectedEvents.map((event) => event.id),
        { eventGroupId: eventGroup.id },
      );
      setEventGroups((current) => [...current, eventGroup]);
      await loadEvents();
      setShowCreateGroup(false);
      setNewGroupName('');
    } catch (error) {
      console.error('Failed to create and assign event group', error);
      setCreateGroupError('Could not create and assign the event group.');
    } finally {
      setCreatingGroup(false);
    }
  };

  const openTagModal = () => {
    setTagIdsToAssign([
      ...new Set(selectedEvents.flatMap((event) => event.tagIds ?? [])),
    ]);
    setAssignTagsError(null);
    setShowTagModal(true);
  };

  const assignTagsToSelection = async () => {
    if (selectedEvents.length === 0 || assigningTags) return;

    setAssigningTags(true);
    setAssignTagsError(null);
    try {
      await EventsApi.patchMany(
        selectedEvents.map((event) => event.id),
        { tagIds: tagIdsToAssign },
      );
      await loadEvents();
      setShowTagModal(false);
    } catch (error) {
      console.error('Failed to assign tags to selected events', error);
      setAssignTagsError('Could not update tags for the selected events.');
    } finally {
      setAssigningTags(false);
    }
  };

  const updateEventTags = async (eventId: Guid, tagIds: Guid[]) => {
    setSavingEventTags((current) => new Set(current).add(eventId));
    try {
      await EventsApi.patch(eventId, { tagIds });
      await loadEvents();
    } catch (error) {
      console.error('Failed to update event tags', error);
    } finally {
      setSavingEventTags((current) => {
        const next = new Set(current);
        next.delete(eventId);
        return next;
      });
    }
  };

  return (
    <>
      <div className={pageStyles.pageHeader}>
        <h3>Output</h3>
      </div>
      <Card
        className={cn(
          cardStyles.BgCard,
          cardStyles.MarginBottom,
          cardStyles.Opaque,
          styles.FilterRow,
        )}
      >
        <Card.Body
          style={{
            display: 'flex',
            gap: '1em',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div>
              <FormCheck
                label={`Past (${stats.total.past})`}
                checked={show.status.past}
                onChange={() =>
                  setShow({
                    ...show,
                    status: { ...show.status, past: !show.status.past },
                  })
                }
              />
            </div>
            <div>
              <FormCheck
                label={`Pending (${stats.total.pending})`}
                checked={show.status.pending}
                onChange={() =>
                  setShow({
                    ...show,
                    status: { ...show.status, pending: !show.status.pending },
                  })
                }
              />
            </div>
            <div>
              <FormCheck
                label={`Published (${stats.total.published})`}
                checked={show.status.published}
                onChange={() =>
                  setShow({
                    ...show,
                    status: {
                      ...show.status,
                      published: !show.status.published,
                    },
                  })
                }
              />
            </div>
            <div>
              <FormCheck
                label={`Archived (${stats.total.suppressed})`}
                checked={show.status.suppressed}
                onChange={() =>
                  setShow({
                    ...show,
                    status: {
                      ...show.status,
                      suppressed: !show.status.suppressed,
                    },
                  })
                }
              />
            </div>
          </div>
          <div>
            {Object.entries(stats?.category).map(([category, count]) => (
              <div key={category}>
                <FormCheck
                  label={`${category}: ${count}`}
                  checked={show.category[category]}
                  onChange={() =>
                    setShow({
                      ...show,
                      category: {
                        ...show.category,
                        [category]: !show.category[category],
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </Card.Body>
      </Card>
      <Card className={cn(cardStyles.BgCard, cardStyles.MarginBottom)}>
        <Card.Body
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75em',
          }}
        >
          <Form.Check
            type="checkbox"
            label={`${allVisibleSelected ? 'Deselect' : 'Select'} all visible`}
            checked={allVisibleSelected}
            ref={(input) => {
              if (input) {
                input.indeterminate =
                  someVisibleSelected && !allVisibleSelected;
              }
            }}
            onChange={(event) => toggleVisibleSelection(event.target.checked)}
            disabled={filteredEvents.length === 0}
          />
          <strong aria-live="polite">{selectedEvents.length} selected</strong>
          <Form.Control
            type="search"
            aria-label="Search events by title"
            placeholder="Search event titles..."
            value={titleSearch}
            onChange={(event) => setTitleSearch(event.target.value)}
            style={{ flex: '1 1 16rem', maxWidth: '24rem' }}
          />
          <FormDropdown
            id="output-event-group-filter"
            variant="outline-secondary"
            title={`${eventGroupFilterTitle}`}
            options={eventGroupFilterOptions}
          />
          {selectedEvents.length > 0 && (
            <>
              <FormSelect
                value="__select__"
                options={[
                  { value: '__select__', label: 'Change category...' },
                  { value: '__none__', label: 'None' },
                  ...categories.map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                ]}
                onChange={(value) => {
                  if (value !== '__select__') {
                    void applyBulkPatch({
                      categoryId: value === '__none__' ? null : value,
                    });
                  }
                }}
              />
              <FormSelect
                value="__select__"
                disabled={loadingEventGroups}
                options={[
                  { value: '__select__', label: 'Change event group...' },
                  { value: '__none__', label: 'No group' },
                  ...availableEventGroups.map((group) => ({
                    value: group.id,
                    label: group.name ?? '(Unnamed group)',
                  })),
                ]}
                onChange={(value) => {
                  if (value !== '__select__') {
                    void applyBulkPatch(
                      value === '__none__'
                        ? { clearEventGroup: true }
                        : { eventGroupId: value },
                    );
                  }
                }}
              />
              <Button
                onClick={() => {
                  setNewGroupName('');
                  setCreateGroupError(null);
                  setShowCreateGroup(true);
                }}
              >
                Create group...
              </Button>
              <Button onClick={openTagModal}>Set tags...</Button>
              {selectedEvents.some((event) => event.status !== 'Published') && (
                <Button
                  onClick={() => void applyBulkPatch({ status: 'Published' })}
                >
                  Publish selected
                </Button>
              )}
              {selectedEvents.some((event) => event.status !== 'Pending') && (
                <Button
                  onClick={() => void applyBulkPatch({ status: 'Pending' })}
                >
                  {selectedEvents.every(
                    (event) => event.status === 'Suppressed',
                  )
                    ? 'Restore selected'
                    : 'Set pending'}
                </Button>
              )}
              {selectedEvents.some(
                (event) => event.status !== 'Suppressed',
              ) && (
                <Button
                  onClick={() => void applyBulkPatch({ status: 'Suppressed' })}
                >
                  Archive selected
                </Button>
              )}
              <Button
                onClick={() =>
                  void applyBulkPatch({
                    requiresReview: !selectedEvents.every(
                      (event) => event.requiresReview,
                    ),
                  })
                }
              >
                {selectedEvents.every((event) => event.requiresReview)
                  ? 'Clear review flag'
                  : 'Flag for review'}
              </Button>
            </>
          )}
        </Card.Body>
      </Card>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(1, 1fr)',
          gap: '1rem',
          placeItems: 'stretch',
        }}
      >
        {filteredEvents.map((e) => (
          <div
            key={e.id}
            className={styles.EventRow}
            style={{ display: 'flex', gap: '1em', alignItems: 'stretch' }}
            ref={(element) => {
              if (element) {
                eventRowRefs.current.set(e.id, element);
              } else {
                eventRowRefs.current.delete(e.id);
              }
            }}
            tabIndex={0}
            role="group"
            aria-label={`Event row: ${e.title}. Use arrow keys to move between events and space to select.`}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) {
                return;
              }
              const index = filteredEvents.findIndex(
                (visibleEvent) => visibleEvent.id === e.id,
              );
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const nextIndex = index + (event.key === 'ArrowDown' ? 1 : -1);
                if (nextIndex >= 0 && nextIndex < filteredEvents.length) {
                  eventRowRefs.current
                    .get(filteredEvents[nextIndex].id)
                    ?.focus();
                }
              } else if (event.key === ' ') {
                event.preventDefault();
                toggleEventSelection(e.id);
              }
            }}
          >
            <Form.Check
              type="checkbox"
              aria-label={`Select ${e.title}`}
              checked={selectedIds.has(e.id)}
              tabIndex={-1}
              onChange={() => toggleEventSelection(e.id)}
            />
            <div style={{ flexGrow: 1 }}>
              <Card
                className={
                  selectedIds.has(e.id) ? styles.SelectedEvent : undefined
                }
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  flexGrow: 1,
                  opacity: e.status === 'Suppressed' ? 0.4 : 1,
                  border: e.requiresReview
                    ? '2px solid #7a3333'
                    : e.status === 'Pending'
                      ? '2px dashed orange'
                      : undefined,
                  boxShadow: e.requiresReview
                    ? '0 0 10px #c96f6f88'
                    : undefined,
                }}
              >
                {
                  <Card.Img
                    src={e.imageUrl ? e.imageUrl : NoImage}
                    style={{
                      maxWidth: '120px',
                      borderTopRightRadius: 0,
                      borderBottomRightRadius: 0,
                    }}
                  />
                }
                <Card.Body
                  style={{
                    display: 'flex',
                    gap: '1em',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <h3>{e.title}</h3>
                    <div className="d-flex flex-wrap align-items-center gap-1 mb-2">
                      {e.tagIds?.length > 0 && (
                        <>
                          <span className="small fw-semibold me-1">Tags:</span>{' '}
                          {e.tagIds.map((tagId) => {
                            const tag = tags.find((item) => item.id === tagId);
                            return (
                              <Badge key={tagId} bg="primary">
                                {tag?.name ?? 'Unknown tag'}
                              </Badge>
                            );
                          })}
                        </>
                      )}
                    </div>
                    <p
                      className={cn(
                        styles.Clamp,
                        !e.description && styles.Muted,
                      )}
                    >
                      {e.description ?? 'No description available'}
                    </p>
                    <label>
                      <h4>
                        {format(
                          new Date(
                            (e.showStartTime ? e.startDateTime : e.startDate)!,
                          ),
                          'MMM dd yyy',
                        )}
                      </h4>
                      {e.showStartTime &&
                        format(new Date(e.startDateTime!), 'hh:mm aa')}
                    </label>
                    <div>
                      {e.detailsUrl && (
                        <SquareButton href={e.detailsUrl} target="_blank">
                          Details
                        </SquareButton>
                      )}
                      {e.ticketUrl && (
                        <SquareButton href={e.ticketUrl} target="_blank">
                          Tickets
                        </SquareButton>
                      )}
                    </div>
                  </div>
                  <div>
                    <SquareButton>
                      <Icon name="copy" />
                    </SquareButton>
                  </div>
                </Card.Body>
              </Card>
              {e.scrapedAtUtc ? (
                <small>
                  <span className="text-muted">Scraped:</span>{' '}
                  {`${format(new Date(e.scrapedAtUtc), 'MM-dd-yy hh:mm aa')}`}
                </small>
              ) : (
                ''
              )}
            </div>
            <div style={{ minWidth: '120px', width: '120px' }}>
              <FormSelect
                label="Category"
                value={
                  categories?.find((c) => c.name == e.categoryName)?.id ?? ''
                }
                options={[
                  { value: '', label: 'None' },
                  ...(categories?.map((c) => ({
                    value: c.id,
                    label: c.name,
                  })) ?? []),
                ]}
                onChange={(value) =>
                  EventsApi.patch(e.id, {
                    categoryId: value || null,
                  }).then(() => loadEvents())
                }
              />
              <FormSelect
                className="mt-2"
                label="Series"
                value={e.eventGroupId ?? ''}
                disabled={loadingEventGroups}
                options={[
                  { value: '', label: 'None' },
                  ...availableEventGroups.map((group) => ({
                    value: group.id,
                    label: group.name ?? '(Unnamed series)',
                  })),
                ]}
                onChange={(value) => void updateEventGroup(e.id, value)}
              />
              <Form.Group className="mt-2">
                <Form.Label>Tags</Form.Label>
                <Form.Select
                  multiple
                  aria-label={`Tags for ${e.title}`}
                  value={eventTagDrafts[e.id] ?? e.tagIds ?? []}
                  disabled={tags.length === 0}
                  onChange={(event) => {
                    const selectedTagIds = Array.from(
                      event.currentTarget.selectedOptions,
                      (option) => option.value,
                    );
                    setEventTagDrafts((current) => ({
                      ...current,
                      [e.id]: selectedTagIds,
                    }));
                  }}
                >
                  {tags.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </Form.Select>
                {!sameTagIds(
                  eventTagDrafts[e.id] ?? e.tagIds ?? [],
                  e.tagIds ?? [],
                ) && (
                  <Button
                    className="mt-1"
                    disabled={savingEventTags.has(e.id)}
                    onClick={() =>
                      void updateEventTags(e.id, eventTagDrafts[e.id] ?? [])
                    }
                  >
                    {savingEventTags.has(e.id) ? 'Saving...' : 'Save tags'}
                  </Button>
                )}
              </Form.Group>
            </div>
            <div className={styles.ActionContainer}>
              <Button
                disabled={e.status === 'Suppressed'}
                onClick={() =>
                  EventsApi.patch(e.id, {
                    status: e.status === 'Pending' ? 'Published' : 'Pending',
                  }).then(() => loadEvents())
                }
              >
                <Icon name={e.status === 'Pending' ? 'publish' : 'unpublish'} />
              </Button>
              <Button
                onClick={() =>
                  EventsApi.patch(e.id, {
                    status:
                      e.status !== 'Suppressed' ? 'Suppressed' : 'Pending',
                  }).then(() => loadEvents())
                }
              >
                <Icon
                  name={e.status !== 'Suppressed' ? 'archive' : 'unarchive'}
                />
              </Button>
              <Button
                onClick={() =>
                  EventsApi.patch(e.id, {
                    requiresReview: !e.requiresReview,
                  }).then(() => loadEvents())
                }
              >
                <Icon name={e.requiresReview ? 'flagOff' : 'flag'} />
              </Button>
            </div>
          </div>
          // <EventCard key={e.id} event={e} />
        ))}
      </div>
      <Modal
        show={showTagModal}
        centered
        onHide={() => {
          if (!assigningTags) setShowTagModal(false);
        }}
      >
        <Modal.Header closeButton={!assigningTags}>
          <Modal.Title>Set tags for selected events</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {tags.length === 0 ? (
            <div className="text-muted">No tags are available.</div>
          ) : (
            tags.map((tag) => (
              <Form.Check
                key={tag.id}
                label={tag.name}
                checked={tagIdsToAssign.includes(tag.id)}
                onChange={(event) =>
                  setTagIdsToAssign((current) =>
                    event.target.checked
                      ? [...current, tag.id]
                      : current.filter((id) => id !== tag.id),
                  )
                }
              />
            ))
          )}
          {assignTagsError && (
            <div className="text-danger mt-2" role="alert">
              {assignTagsError}
            </div>
          )}
          <div className="text-muted mt-2">
            These tags will replace the current tags on {selectedEvents.length}{' '}
            selected event{selectedEvents.length === 1 ? '' : 's'}.
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            disabled={assigningTags}
            onClick={() => setShowTagModal(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={assigningTags}
            onClick={() => void assignTagsToSelection()}
          >
            {assigningTags ? 'Saving...' : 'Apply tags'}
          </Button>
        </Modal.Footer>
      </Modal>
      <Modal
        show={showCreateGroup}
        centered
        onHide={() => {
          if (!creatingGroup) setShowCreateGroup(false);
        }}
      >
        <Modal.Header closeButton={!creatingGroup}>
          <Modal.Title>Create event group</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group>
            <Form.Label>Group name</Form.Label>
            <Form.Control
              autoFocus
              value={newGroupName}
              onChange={(event) => setNewGroupName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void createGroupForSelection();
                }
              }}
            />
          </Form.Group>
          {createGroupError && (
            <div className="text-danger mt-2" role="alert">
              {createGroupError}
            </div>
          )}
          <div className="text-muted mt-2">
            This group will be assigned to {selectedEvents.length} selected
            event{selectedEvents.length === 1 ? '' : 's'}.
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            disabled={creatingGroup}
            onClick={() => setShowCreateGroup(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!newGroupName.trim() || creatingGroup}
            onClick={() => void createGroupForSelection()}
          >
            {creatingGroup ? 'Creating...' : 'Create and assign'}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
};
