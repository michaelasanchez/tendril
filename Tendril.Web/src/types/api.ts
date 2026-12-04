// src/types/api.ts
export type Guid = string;

export interface Category {
  id: Guid;
  name: string;
  description: string;
  parentId: Guid | null;
  eventCount: number;
}

export interface Tag {
  id: Guid;
  name: string;
}

export interface Venue {
  id: Guid;
  name: string;
  address: string;
  website?: string;
}

export type HttpMethod = 'Get' | 'Post';

export type ApiParameterSource = 'Static' | 'Parent';

export type ApiParameterTarget = 'Query' | 'Header' | 'Body';

export interface ApiParameter {
  id: Guid;
  key: string;
  template: string;
  source: ApiParameterSource;
  target: ApiParameterTarget;
  isRequired: boolean;
}

export type ExecutionMode = 'Static' | 'Dynamic' | 'Api';

export type ExtractionStrategy =
  | 'Css'
  | 'JsonLd'
  | 'JsonPath'
  | 'Regex'
  | 'XPath';

export type PaginationType = 'None' | 'InfiniteScroll' | 'NextButton';

export type ScraperState = 'Unknown' | 'Healthy' | 'Unhealthy';

export interface ParentScraper {
  id: Guid;
  name: string;
}

export interface ScraperDefinition {
  id: Guid;
  name: string;
  baseUrl: string;
  isEventFeed: boolean;
  disabled: boolean;
  notes: string;
  hasSuggestions: boolean;
  requiresReview: boolean;
  pendingEvents: number;
  executionMode: ExecutionMode;
  extractionStrategy: ExtractionStrategy;
  paginationType: PaginationType;
  useYearTracking: boolean;
  useHeadlessBrowser: boolean;
  state: ScraperState;
  stateMessage: string;
  lastSuccessUtc?: string | null;
  lastFailureUtc?: string | null;
  lastErrorMessage?: string | null;
  venueId?: Guid | null;
  parents?: ParentScraper[] | null;

  method?: HttpMethod | null;
  parameters?: ApiParameter[] | null;
}

export type ActionType =
  | 'Container'
  | 'Text'
  | 'Attribute'
  | 'Synchronize'
  | 'Click'
  | 'Hover'
  | 'Scroll'
  | 'Input'
  | 'CaptureLink'
  | 'FollowLink'
  | 'ConstantValue'
  | 'CallApi';

export type SynchronizationCondition =
  | 'Delay'
  | 'SelectorAttached'
  | 'SelectorVisible'
  | 'SelectorHidden'
  | 'DomContentLoaded'
  | 'Load'
  | 'NetworkIdle'
  | 'JsonLdPresent';

export interface ScraperAction {
  id: Guid;
  scraperDefinitionId: Guid;
  name: string;
  fieldName: string;
  order: number;
  root: boolean;
  type: ActionType;
  selector: string;
  attribute: string | null;
  synchronization: SynchronizationCondition | null;
  delay: number | null;
  constantValue: string | null;
  interactionValue: string | null;
  childScraperId: Guid | null;
  ignoreDuplicateUrls: boolean;
  isPaginationTrigger: boolean;
  disabled: boolean;
}

export type TransformType =
  | 'None'
  | 'Constant'
  | 'Trim'
  | 'RegexExtract'
  | 'RegexReplace'
  | 'Split'
  | 'Combine'
  | 'ParseDate'
  | 'ParseTime'
  | 'ParseExact'
  | 'ToLower'
  | 'ToUpper'
  | 'Currency'
  | 'DecodeHtml'
  | 'StripHtml'
  | 'SrcSetToUrl';

export interface ScraperMappingRule {
  id: Guid;
  scraperDefinitionId: Guid;
  targetField: string;
  sourceField: string;
  combineWithField: string | null;
  order: number;
  transformType: TransformType;
  preserveExisting: boolean;
  constantValue: string | null;
  format: string | null;
  regexPattern: string | null;
  regexReplacement: string | null;
  splitDelimiter: string | null;
  disabled: boolean;
}

export type ConditionType =
  | 'Default'
  | 'Equals'
  | 'NotEquals'
  | 'Contains'
  | 'NotContains'
  | 'StartsWith'
  | 'EndsWith'
  | 'GreaterThan'
  | 'LessThan'
  | 'GreaterThanOrEqualTo'
  | 'LessThanOrEqualTo'
  | 'RegexMatch'
  | 'RegexNotMatch';

export interface RuleAssignment {
  id: Guid;
  categoryId: Guid | null;
  tagId: Guid | null;
}

export interface ScraperClassificationRule {
  id: Guid;
  scraperDefinitionId: Guid;
  order: number;
  disabled: boolean;
  sourceJsonPath: string;
  conditionType: ConditionType;
  conditionValue: string;
  assignments: RuleAssignment[];
}

export interface AttemptLogEntry {
  timestampUtc: string;
  level: string;
  message: string;
  stackTrace: string;
}

export type AttemptStatus =
  | 'Running'
  | 'Succeeded'
  | 'Warning'
  | 'Failed';

export interface ScraperAttemptHistory {
  id: Guid;
  scraperDefinitionId: Guid;
  scheduledTaskRunId: Guid | null;
  scraperName: string | null;
  startTimeUtc: string;
  endTimeUtc: string | null;
  status: AttemptStatus;
  extracted: number;
  mapped: number;
  created: number;
  updated: number;
  skipped: number;
  errored: number;
  errorMessage: string | null;
  logEntries: AttemptLogEntry[];
}

export interface ScheduledTask {
  id: Guid;
  name: string;
  notes: string | null;
  isDisabled: boolean;
  cronExpression: string;
  nextRunAtUtc: string;
  selectionStrategy: string;
  status: string;
  lastRunStartedAtUtc: string | null;
  lastRunCompletedAtUtc: string | null;
  scraperIds: Guid[];
}

export interface ScheduledTaskRun {
  id: Guid;
  scheduledTaskId: Guid;
  scheduledTaskName: string;
  status: 'Running' | 'Completed' | 'Retrying' | 'Failed' | string;
  startTimeUtc: string;
  endTimeUtc: string | null;
  retryCount: number;
  attemptCount: number;
  successfulAttemptCount: number;
  warningAttemptCount: number;
  failedAttemptCount: number;
  inProgressAttemptCount: number;
  attempts: ScheduledTaskRunAttempt[];
}

export interface ScheduledTaskRunAttempt {
  id: Guid;
  scraperDefinitionId: Guid;
  scraperName: string;
  status: 'Running' | 'Succeeded' | 'Failed' | string;
  startTimeUtc: string;
  endTimeUtc: string | null;
  extracted: number;
  mapped: number;
  created: number;
  updated: number;
  skipped: number;
  errored: number;
  errorMessage: string | null;
}

export interface ScrapedEventRaw {
  id: Guid;
  scraperDefinitionId?: Guid | null;
  scraperAttemptHistoryId?: Guid | null;
  eventId: Guid | null;
  scrapedAtUtc: string;
  rawDataJson: string | null;
}

export type EventRevisionReason =
  | 'FieldUpdate'
  | 'Superseded'
  | 'Merge'
  | 'Disable'
  | 'Cancelled';

export interface EventRevision {
  id: Guid;
  eventId: Guid;
  eventTitle: string | null;
  rawEventId: Guid;
  changedAtUtc: string;
  reason: EventRevisionReason;
  changedFieldsJson: string | null;
}

export interface MappingSummary {
  title: boolean;
  description: boolean;
  location: boolean;
  venue: boolean;
  startUtc: boolean;
  endUtc: boolean;
  minPrice: boolean;
  maxPrice: boolean;
  detailsUrl: boolean;
  imageUrl: boolean;
  ticketUrl: boolean;
}

export interface ScraperSummary {
  name: string;
  mapping: MappingSummary;
}

export interface PagedResponse<T> {
  items: T[];
  nextCursor: Guid | null;
  hasNextPage: boolean;
  totalCount: number;
}

export interface EventResponse extends PagedResponse<Event> {
  categoryIds: Guid[];
  venueIds: Guid[];
}

export interface AdminEventResponse extends PagedResponse<AdminEvent> {
  categoryIds: Guid[];
  venueIds: Guid[];
}

export type EventStatus = 'Pending' | 'Published' | 'Suppressed';

export interface EventGroup {
  id: Guid;
  name: string | null;
}

export interface Event {
  id: Guid;
  eventGroupId: Guid | null;
  title: string;
  location: string;
  description: string;
  startDateTime: string | null;
  startDate: string | null;
  showStartTime: boolean;
  endDateTime: string | null;
  endDate: string | null;
  showEndTime: boolean | null;
  minPrice: number | null;
  maxPrice: number | null;
  imageUrl: string | null;
  detailsUrl: string | null;
  ticketUrl: string | null;
  categoryId: Guid | null;
  categoryName: string | null;
  tagIds: Guid[];
  venueName: string;
  venueUrl: string;
  status: EventStatus;
  requiresReview: boolean;
  scrapedAtUtc: string;
  updatedAtUtc: string;
  reviewRequiredAtUtc: string;
}

export interface AdminEvent extends Event {
  scraperId: Guid | null;
  scraperName: string | null;
}

export interface PendingEventReviewDto {
  pendingEvent: Event;
  potentialMatches: Event[];
  scraperId: Guid;
}

export interface PotentiallyRemovedEvent {
  event: Event;
  scraperId: Guid;
  scraperName: string;
  lastSeenUtc: string;
  attemptsSinceSeen: number;
}

export type LogLevel = 'Information' | 'Warning' | 'Error';

export interface ScrapeRunLog {
  timestampUtc: string;
  level: LogLevel;
  message: string;
}

export interface ScrapeRunResponse {
  success: boolean;
  error?: string | null;
  raw?: { fields: {} }[];
  mapped?: {}[];
  logs?: ScrapeRunLog[];
}
