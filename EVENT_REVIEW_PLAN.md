# Event Review Improvement Plan

## Decisions

- The scraper and date filters are global and apply to All Events, Pending Review, Published Duplicates, and Potentially Removed.
- Resolving a conflict that affects multiple events must show the affected events and require explicit confirmation.
- Performance work beyond the immediate filtering improvements should be guided by query and response measurements.

## Priorities

### P0: Make shared filters predictable and effective

1. Define one shared filter contract for scraper, start date, and end date; make the page header the single source of truth for all tabs.
2. Ensure each tab sends/applies the shared filters consistently. Move Potentially Removed filtering into its API/repository query so large result sets are narrowed before transfer.
3. Keep All Events-only title, status, and category filters separate from shared filters. A shared-filter change must not silently apply unsaved local filter drafts; explicitly merge shared values with the last applied local filters, or clearly mark and apply the complete filter set.
4. Make the default date behavior explicit and consistent with the global-filter decision. Today as the start date narrows every tab, including All Events and Potentially Removed; provide a clear way to clear or adjust it.
5. Add focused tests for date boundaries, scraper filtering, empty bounds, and interactions between shared and tab-specific filters.

**Done when:** all four tabs show the same selected shared values and return the expected filtered records; changing shared filters cannot unexpectedly apply an unsubmitted local draft; Potentially Removed does not download records excluded by server-supported filters.

### P1: Make destructive duplicate decisions legible and safe

1. Before resolving a conflict, calculate and display exactly which records will be retained and which will be suppressed, including titles and statuses.
2. Require confirmation whenever the operation affects more than one other event; make the primary action wording state the outcome rather than only naming the kept event.
3. Handle zero/one/many-match cases explicitly, including the case where a selected event is not the incoming event.
4. Add tests around the resolution matrix for Pending Review and Published Duplicates, including multi-match cases and suppression/publish outcomes.

**Done when:** a reviewer can predict the exact status changes before committing, and tests verify no unintended event is suppressed.

### P2: Close the action feedback and recovery gap

1. Replace console-only handling with visible success and failure states for publish, suppress, archive, category update, and duplicate resolution.
2. Keep the affected row visible and actionable after a failure; prevent duplicate submissions while a request is in flight.
3. Record an audit trail for decisions: reviewer, timestamp, affected event IDs, prior/new statuses, and the resolution reason.
4. Add an undo/reversal path where the domain permits it; otherwise expose the audit details and a clear manual recovery route.
5. Test failed requests, retries, repeated clicks, and successful status updates.

**Done when:** reviewers can tell whether an action succeeded, understand what changed, and recover or investigate when it did not.

### P3: Give Potentially Removed reviewers enough evidence

1. Show why each event is considered missing: last-seen time, attempts counted, and enough run context to distinguish a scraper outage or coverage change from a real removal.
2. Make the evidence inspectable from the row, while keeping archive/cancel actions tied to the selected reason.
3. Preserve the review-only behavior; do not automatically suppress or cancel events based solely on absence counts.
4. Add tests for which attempts count as valid evidence and for date/scraper filtering of the resulting queue.

**Done when:** the reviewer can assess the evidence and its limitations before archiving or marking an event cancelled.

### P4: Measure and then optimize duplicate-review performance

1. Record endpoint duration, candidate count, potential-match query count, serialized response size, and database query timing for representative date ranges.
2. Compare measurements before and after shared server-side filters, especially broad scraper/date selections.
3. If cost remains high, replace the per-candidate potential-match query pattern with a batched approach while preserving match scoring and duplicate de-duplication behavior.
4. If response size remains high, define a review-specific DTO that includes only fields used by the comparison and action UI; fetch full event details on demand where appropriate.
5. Add correctness tests for batched matching and a repeatable performance check or documented baseline.

**Done when:** measured query count, latency, and payload size meet agreed thresholds without changing duplicate detection results.

### P5: Verify mobile and cross-tab usability

1. Exercise the mobile comparison selector with zero, one, and multiple potential matches; verify incoming and selected existing events remain easy to distinguish.
2. Verify comparison details stay synchronized with the selected match and action controls remain reachable without horizontal page overflow.
3. Verify shared filters remain visible and usable on narrow screens and that each tab retains its independent local state when switching.
4. Check keyboard navigation, labels, focus visibility, and screen-reader status announcements for filters, confirmations, and action feedback.

**Done when:** the main review flow can be completed on a narrow viewport without losing comparison context, controls, or action feedback.

## Suggested Delivery Order

1. P0 shared-filter semantics and server-side filtering.
2. P1 explicit duplicate-resolution impact and confirmation.
3. P2 action feedback, audit history, and recovery.
4. P3 missing-event evidence.
5. P4 instrumentation followed by measured optimization.
6. P5 mobile/accessibility verification alongside each user-facing change, then a final end-to-end pass.

## Open Implementation Questions

- What response-size and endpoint-latency targets should define success for the published-duplicates query?
- Should undo be a time-limited UI action, or should recovery be performed through the event history/admin tools?
- Which reviewer identity is available to record in the audit trail (authenticated user, service identity, or both)?