import cn from 'classnames';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Spinner } from 'react-bootstrap';
import { ScrapersApi } from '../../api/scrapers';
import type { ScraperSummary } from '../../types/api';
import styles from './SummaryPage.module.css';

interface Props {}

interface SummaryKey {
  key: string;
  priority: number;
}

const summaryKeys: SummaryKey[] = [
  { key: 'title', priority: 1 },
  { key: 'description', priority: 1 },
  { key: 'location', priority: 1 },
  { key: 'venue', priority: 1 },
  { key: 'startUtc', priority: 1 },
  { key: 'endUtc', priority: 2 },
  { key: 'minPrice', priority: 2 },
  { key: 'maxPrice', priority: 2 },
  { key: 'detailsUrl', priority: 1 },
  { key: 'imageUrl', priority: 1 },
  { key: 'ticketUrl', priority: 1 },
];

// const stickyStyle: React.CSSProperties = {};

export const SummaryPage: React.FC<Props> = () => {
  const [summaries, setSummaries] = useState<ScraperSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadSummaries = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(false);
    try {
      const summaries = await ScrapersApi.getFeedSummaries(signal);

      setSummaries(
        summaries.sort((a, b) =>
          a.name.replace('The ', '').localeCompare(b.name.replace('The ', '')),
        ),
      );
    } catch (err) {
      if (!signal?.aborted) {
        console.error('Failed to fetch mapping summaries', err);
        setError(true);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSummaries(controller.signal);
    return () => controller.abort();
  }, [loadSummaries]);

  return (
    <section>
      <header className="py-3">
        <h1 className="h3 mb-1">Mapping coverage</h1>
        <p className="text-muted mb-0">Configured event fields across feed scrapers.</p>
      </header>
      {error && <Alert variant="danger">Could not load mapping coverage.</Alert>}
      {loading && <div className="py-4 text-center"><Spinner animation="border" /></div>}
      {!loading && !error && summaries.length === 0 && (
        <p className="text-muted py-3" role="status">
          No feed scrapers found.
        </p>
      )}
      {!loading && !error && summaries.length > 0 && <div
        className={styles.Grid}
        style={{
          gridTemplateColumns: `minmax(180px, max-content) repeat(${summaries.length}, minmax(140px, 1fr))`,
        }}
      >
      <div className={cn(styles.Cell, styles.Header, styles.Sticky)}>
        Field / Summary
      </div>
      {summaries.map((summary, i) => (
        <div key={`name-${i}`} className={cn(styles.Cell, styles.Header)}>
          {summary.name}
        </div>
      ))}

      {summaryKeys.map((field, j) => (
        <React.Fragment key={field.key}>
          <div className={cn(styles.Cell, styles.Header, styles.Sticky)}>
            {field.key}
          </div>

          {summaries.map((summary, i) => (
            <div key={`${i}-${j}`} className={cn(styles.Cell, styles.Data)}>
              {(summary.mapping as any)[field.key] ? '\u25cf' : ''}
            </div>
          ))}
        </React.Fragment>
      ))}
      </div>}
    </section>
  );
};

export default SummaryPage;