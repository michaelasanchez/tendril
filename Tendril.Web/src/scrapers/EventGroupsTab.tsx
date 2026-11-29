import { Pencil, RefreshCw, Save, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Form, Spinner, Table } from 'react-bootstrap';
import { EventGroupsApi } from '../api/eventGroups';
import type { Event, EventGroup, Guid } from '../types/api';
import styles from './EventGroupsTab.module.css';

interface Props {
  events: Event[];
}

export const EventGroupsTab: React.FC<Props> = ({ events }) => {
  const [groups, setGroups] = useState<EventGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<Guid | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savingGroupId, setSavingGroupId] = useState<Guid | null>(null);

  const groupIdsKey = useMemo(
    () =>
      [...new Set(events.flatMap((event) =>
        event.eventGroupId ? [event.eventGroupId] : [],
      ))]
        .sort()
        .join(','),
    [events],
  );

  useEffect(() => {
    const controller = new AbortController();
    const groupIds = new Set(groupIdsKey ? groupIdsKey.split(',') : []);

    setRefreshing(true);
    setLoading(true);

    if (!groupIds.size) {
      setGroups([]);
      setError(null);
      setLastUpdated(new Date());
      setLoading(false);
      setRefreshing(false);
      return () => controller.abort();
    }

    EventGroupsApi.getAll(controller.signal)
      .then((allGroups) => {
        if (controller.signal.aborted) return;

        setGroups(allGroups.filter((group) => groupIds.has(group.id)));
        setError(null);
        setLastUpdated(new Date());
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load event groups.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => controller.abort();
  }, [groupIdsKey, refreshToken]);

  const membersByGroup = useMemo(() => {
    return new Map(
      groups.map((group) => [
        group.id,
        events.filter((event) => event.eventGroupId === group.id),
      ]),
    );
  }, [events, groups]);

  const groupedEventCount = events.filter((event) => event.eventGroupId).length;
  const ungroupedEventCount = events.length - groupedEventCount;

  const startRename = (group: EventGroup) => {
    setEditingGroupId(group.id);
    setEditingName(group.name ?? '');
    setError(null);
  };

  const cancelRename = () => {
    setEditingGroupId(null);
    setEditingName('');
  };

  const saveRename = async (group: EventGroup) => {
    const name = editingName.trim();
    if (!name || savingGroupId) return;

    setSavingGroupId(group.id);
    setError(null);

    try {
      await EventGroupsApi.update(group.id, name);
      setGroups((current) =>
        current.map((item) =>
          item.id === group.id ? { ...item, name } : item,
        ),
      );
      setLastUpdated(new Date());
      cancelRename();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not rename the event group.',
      );
    } finally {
      setSavingGroupId(null);
    }
  };

  return (
    <main className={styles.Page}>
      <header className={styles.PageHeader}>
        <div>
          <p className={styles.Eyebrow}>SCRAPER OUTPUT</p>
          <h1>Event groups</h1>
          <p className={styles.Subtitle}>
            Rename groups assigned to this scraper’s events.
          </p>
        </div>
        <div className={styles.HeaderActions}>
          <span className={styles.UpdatedAt}>
            {lastUpdated
              ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
              : 'Waiting for first refresh'}
          </span>
          <Button
            variant="outline-secondary"
            size="sm"
            disabled={refreshing}
            onClick={() => setRefreshToken((value) => value + 1)}
          >
            <RefreshCw
              size={15}
              className={refreshing ? styles.Spin : undefined}
            />
            Refresh
          </Button>
        </div>
      </header>

      {error && (
        <Alert variant="warning" className={styles.Alert}>
          {error}
        </Alert>
      )}

      <section className={styles.Summary} aria-label="Event group summary">
        <SummaryValue label="Groups" value={groups.length} />
        <SummaryValue label="Grouped events" value={groupedEventCount} />
        <SummaryValue label="Ungrouped events" value={ungroupedEventCount} />
      </section>

      <section className={styles.GroupSection}>
        <div className={styles.SectionHeading}>
          <h2>Groups used by this scraper</h2>
          <span>{groups.length} total</span>
        </div>
        <div className={styles.TableWrap}>
          <Table responsive className={styles.GroupTable}>
            <thead>
              <tr>
                <th>Group name</th>
                <th>Events</th>
                <th>Members</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const members = membersByGroup.get(group.id) ?? [];
                const editing = editingGroupId === group.id;
                const saving = savingGroupId === group.id;

                return (
                  <tr key={group.id}>
                    <td className={styles.NameCell}>
                      {editing ? (
                        <Form.Control
                          autoFocus
                          aria-label={`Name for ${group.name ?? 'event group'}`}
                          value={editingName}
                          onChange={(event) => setEditingName(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void saveRename(group);
                            } else if (event.key === 'Escape') {
                              cancelRename();
                            }
                          }}
                        />
                      ) : (
                        <strong>{group.name || '(Unnamed group)'}</strong>
                      )}
                    </td>
                    <td>{members.length}</td>
                    <td>
                      <div className={styles.Members}>
                        {members.slice(0, 3).map((event) => (
                          <span key={event.id}>{event.title}</span>
                        ))}
                        {members.length > 3 && (
                          <small>+{members.length - 3} more</small>
                        )}
                      </div>
                    </td>
                    <td className={styles.Actions}>
                      {editing ? (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={!editingName.trim() || saving}
                            aria-label="Save event group name"
                            onClick={() => void saveRename(group)}
                          >
                            {saving ? <Spinner size="sm" /> : <Save size={15} />}
                            Save
                          </Button>
                          <Button
                            variant="outline-secondary"
                            size="sm"
                            disabled={saving}
                            aria-label="Cancel renaming event group"
                            onClick={cancelRename}
                          >
                            <X size={15} />
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline-secondary"
                          size="sm"
                          aria-label={`Rename ${group.name ?? 'event group'}`}
                          onClick={() => startRename(group)}
                        >
                          <Pencil size={15} />
                          Rename
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!loading && groups.length === 0 && (
                <tr>
                  <td colSpan={4} className={styles.Empty}>
                    No event groups are assigned to this scraper yet. Create or
                    assign one from the Output tab.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={4} className={styles.Loading}>
                    <Spinner size="sm" /> Loading event groups...
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
      </section>
    </main>
  );
};

function SummaryValue({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.SummaryValue}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
