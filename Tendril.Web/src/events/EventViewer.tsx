import cn from 'classnames';
import { format } from 'date-fns';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Card, Form } from 'react-bootstrap';
import { EventsApi } from '../api/events';
import NoImage from '../assets/no-image.svg';
import { SquareButton as Button, SquareButton } from '../components/button';
import { FormInputSelect, FormSelect } from '../components/form';
import { Icon } from '../components/Icon';
import type {
  AdminEvent,
  Category,
  Event,
  EventGroup,
  Guid,
  Tag,
} from '../types/api';
import styles from './EventViewer.module.css';

interface Props {
  events: Event[];
  categories: Category[];
  eventGroups: EventGroup[];
  eventGroupOptions?: EventGroup[];
  tags: Tag[];
  loadingEventGroups: boolean;
  loadEvents: () => Promise<void>;
  selectedIds?: ReadonlySet<Guid>;
  onToggleSelection?: (eventId: Guid) => void;
  seenEventIds?: ReadonlySet<Guid>;
}

const sameTagIds = (left: Guid[], right: Guid[]) =>
  left.length === right.length && left.every((id) => right.includes(id));

export const EventViewer: React.FC<Props> = ({
  events,
  categories,
  eventGroups,
  eventGroupOptions,
  tags,
  loadingEventGroups,
  loadEvents,
  selectedIds,
  onToggleSelection,
  seenEventIds,
}) => {
  const [eventTagDrafts, setEventTagDrafts] = useState<Record<Guid, Guid[]>>(
    {},
  );
  const [savingEventTags, setSavingEventTags] = useState<Set<Guid>>(
    () => new Set(),
  );
  const eventRowRefs = useRef(new Map<Guid, HTMLDivElement>());
  const isSelectable =
    selectedIds !== undefined && onToggleSelection !== undefined;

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
  const groupsForEventOptions = eventGroupOptions ?? availableEventGroups;

  const updateEventGroup = (eventId: Guid, groupId: string) =>
    EventsApi.patch(
      eventId,
      groupId ? { eventGroupId: groupId } : { clearEventGroup: true },
    ).then(loadEvents);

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
    <div className={styles.EventList}>
      {events.map((eventItem, index) => {
        const isSelected = selectedIds?.has(eventItem.id) ?? false;

        return (
          <div
            key={eventItem.id}
            className={styles.EventRow}
            ref={(element) => {
              if (element) {
                eventRowRefs.current.set(eventItem.id, element);
              } else {
                eventRowRefs.current.delete(eventItem.id);
              }
            }}
            tabIndex={isSelectable ? 0 : undefined}
            role={isSelectable ? 'group' : undefined}
            aria-label={
              isSelectable
                ? `Event row: ${eventItem.title}. Use arrow keys to move between events and space to select.`
                : undefined
            }
            onKeyDown={(keyboardEvent) => {
              if (
                !isSelectable ||
                keyboardEvent.target !== keyboardEvent.currentTarget
              ) {
                return;
              }

              if (
                keyboardEvent.key === 'ArrowDown' ||
                keyboardEvent.key === 'ArrowUp'
              ) {
                keyboardEvent.preventDefault();
                const nextIndex =
                  index + (keyboardEvent.key === 'ArrowDown' ? 1 : -1);
                if (nextIndex >= 0 && nextIndex < events.length) {
                  eventRowRefs.current.get(events[nextIndex].id)?.focus();
                }
              } else if (keyboardEvent.key === ' ') {
                keyboardEvent.preventDefault();
                onToggleSelection?.(eventItem.id);
              }
            }}
          >
            {isSelectable && (
              <Form.Check
                type="checkbox"
                aria-label={`Select ${eventItem.title}`}
                checked={isSelected}
                tabIndex={-1}
                onChange={() => onToggleSelection?.(eventItem.id)}
              />
            )}
            <div style={{ flexGrow: 1 }}>
              <Card
                className={isSelected ? styles.SelectedEvent : undefined}
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  flexGrow: 1,
                  opacity: eventItem.status === 'Suppressed' ? 0.4 : 1,
                  border: eventItem.requiresReview
                    ? '2px solid #7a3333'
                    : eventItem.status === 'Pending'
                      ? '2px dashed orange'
                      : eventItem.status === 'Suppressed'
                        ? '2px dashed darkred'
                        : undefined,
                  boxShadow: eventItem.requiresReview
                    ? '0 0 10px #c96f6f88'
                    : undefined,
                }}
              >
                <Card.Img
                  src={eventItem.imageUrl || NoImage}
                  loading="lazy"
                  decoding="async"
                  style={{
                    maxWidth: '120px',
                    borderTopRightRadius: 0,
                    borderBottomRightRadius: 0,
                  }}
                />
                <Card.Body
                  style={{
                    display: 'flex',
                    gap: '1em',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <h3 className="mb-0">{eventItem.title}</h3>
                      {seenEventIds?.has(eventItem.id) && (
                        <Badge bg="info" text="dark">
                          Seen on last successful run
                        </Badge>
                      )}
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-1 mb-2">
                      {eventItem.tagIds?.length > 0 && (
                        <>
                          <span className="small fw-semibold me-1">Tags:</span>{' '}
                          {eventItem.tagIds.map((tagId) => {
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
                        !eventItem.description && styles.Muted,
                      )}
                    >
                      {eventItem.description ?? 'No description available'}
                    </p>
                    <label>
                      <h4>
                        {format(
                          new Date(
                            (eventItem.showStartTime
                              ? eventItem.startDateTime
                              : eventItem.startDate)!,
                          ),
                          'MMM dd yyy',
                        )}
                      </h4>
                      {eventItem.showStartTime &&
                        format(new Date(eventItem.startDateTime!), 'hh:mm aa')}
                    </label>
                    <div>
                      {eventItem.detailsUrl && (
                        <SquareButton
                          href={eventItem.detailsUrl}
                          target="_blank"
                        >
                          Details
                        </SquareButton>
                      )}
                      {eventItem.ticketUrl && (
                        <SquareButton
                          href={eventItem.ticketUrl}
                          target="_blank"
                        >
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
              {eventItem.scrapedAtUtc && (
                <div>
                  {(eventItem as AdminEvent).scraperName && (
                    <small>{(eventItem as AdminEvent).scraperName}</small>
                  )}
                  <div>
                    <small>
                      <span className="text-muted">Scraped:</span>{' '}
                      {format(
                        new Date(eventItem.scrapedAtUtc),
                        'MM-dd-yy hh:mm aa',
                      )}
                    </small>
                  </div>
                </div>
              )}
            </div>
            <div style={{ minWidth: '140px', width: '140px' }}>
              <FormInputSelect
                label="Category"
                value={
                  categories.find((c) => c.id == eventItem.categoryId)?.name ??
                  ''
                }
                options={[
                  { value: '', label: 'None' },
                  ...categories.map((category) => ({
                    value: category.name,
                    label: category.name,
                  })),
                ]}
                onChange={(value) =>
                  EventsApi.patch(eventItem.id, {
                    categoryId: value || undefined,
                    clearCategory: !value,
                  }).then(loadEvents)
                }
              />
              <FormSelect
                className="mt-2"
                label="Series"
                value={eventItem.eventGroupId ?? ''}
                disabled={loadingEventGroups}
                options={[
                  { value: '', label: 'None' },
                  ...groupsForEventOptions.map((group) => ({
                    value: group.id,
                    label: group.name ?? '(Unnamed series)',
                  })),
                ]}
                onChange={(value) => void updateEventGroup(eventItem.id, value)}
              />
              <Form.Group className="mt-2">
                <Form.Label>Tags</Form.Label>
                <Form.Select
                  multiple
                  aria-label={`Tags for ${eventItem.title}`}
                  value={eventTagDrafts[eventItem.id] ?? eventItem.tagIds ?? []}
                  disabled={tags.length === 0}
                  onChange={(changeEvent) => {
                    const selectedTagIds = Array.from(
                      changeEvent.currentTarget.selectedOptions,
                      (option) => option.value,
                    );
                    setEventTagDrafts((current) => ({
                      ...current,
                      [eventItem.id]: selectedTagIds,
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
                  eventTagDrafts[eventItem.id] ?? eventItem.tagIds ?? [],
                  eventItem.tagIds ?? [],
                ) && (
                  <Button
                    className="mt-1"
                    disabled={savingEventTags.has(eventItem.id)}
                    onClick={() =>
                      void updateEventTags(
                        eventItem.id,
                        eventTagDrafts[eventItem.id] ?? [],
                      )
                    }
                  >
                    {savingEventTags.has(eventItem.id)
                      ? 'Saving...'
                      : 'Save tags'}
                  </Button>
                )}
              </Form.Group>
            </div>
            <div className={styles.ActionContainer}>
              <Button
                disabled={eventItem.status === 'Suppressed'}
                onClick={() =>
                  EventsApi.patch(eventItem.id, {
                    status:
                      eventItem.status === 'Pending' ? 'Published' : 'Pending',
                  }).then(loadEvents)
                }
              >
                <Icon
                  name={
                    eventItem.status === 'Pending' ? 'publish' : 'unpublish'
                  }
                />
              </Button>
              <Button
                onClick={() =>
                  EventsApi.patch(eventItem.id, {
                    status:
                      eventItem.status !== 'Suppressed'
                        ? 'Suppressed'
                        : 'Pending',
                  }).then(loadEvents)
                }
              >
                <Icon
                  name={
                    eventItem.status !== 'Suppressed' ? 'archive' : 'unarchive'
                  }
                />
              </Button>
              <Button
                onClick={() =>
                  EventsApi.patch(eventItem.id, {
                    requiresReview: !eventItem.requiresReview,
                  }).then(loadEvents)
                }
              >
                <Icon name={eventItem.requiresReview ? 'flagOff' : 'flag'} />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
