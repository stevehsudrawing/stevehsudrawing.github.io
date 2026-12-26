/**
 * GitHub activity composable — wraps useGithubApi for the Events API
 * and computes aggregated event-type statistics for the bar chart.
 *
 * Endpoint: GET /users/stevehsudrawing/events/public?per_page=100
 * Cache: 1-hour stale-while-revalidate (via useGithubApi).
 *
 * Deduplication: IssuesEvent with action "labeled" is skipped because
 * an "opened" event for the same issue is always present in the feed.
 *
 * Windowing: the feed is trimmed to the last 30 days client-side — the
 * Events API has no date parameter and can return stale entries despite
 * its documented 30-day window (a 2-year-old `PublicEvent` appeared in
 * the 2026-09-19 response).
 */

import { computed, type ComputedRef } from "vue";
import { GITHUB_USERNAME } from "../../../configs/site-meta";
import { GITHUB_EVENTS_CACHE } from "../../platform/storage";
import {
  type ActivityStat,
  type DailyStat,
  type GithubEvent,
} from "../../types/app";
import type { IconName } from "../../types/icons";
import type { CachedFetchState } from "../core/useCachedFetch";
import { useGithubApi } from "./useGithubApi";

// =========================================================================
// Constants
// =========================================================================

/**
 * GitHub Events API endpoint for the site owner.
 *
 * The Events API accepts NO date parameter (only `per_page` / `page`),
 * so the rolling 30-day window is re-applied client-side — see
 * `filterRecentEvents()`.
 */
const EVENTS_URL = `https://api.github.com/users/${GITHUB_USERNAME}/events/public?per_page=100`;

/** Rolling activity window surfaced across the site (days). */
const ACTIVITY_WINDOW_DAYS = 30;

/** Rolling activity window (milliseconds). */
const ACTIVITY_WINDOW_MS = ACTIVITY_WINDOW_DAYS * 24 * 60 * 60 * 1000;

// =========================================================================
// Helpers
// =========================================================================

/**
 * Trim an events feed to the rolling activity window.
 *
 * The Events API documents a 30-day window, yet real responses can
 * carry stale entries, so the window is enforced client-side. Events
 * with a missing or unparseable `created_at` are dropped.
 *
 * @param events - Raw events from the Events API.
 * @returns The events created within the last {@link ACTIVITY_WINDOW_DAYS} days.
 */
function filterRecentEvents(events: GithubEvent[]): GithubEvent[] {
  const threshold = Date.now() - ACTIVITY_WINDOW_MS;
  return events.filter((event) => {
    const timestamp = Date.parse(event.created_at);
    return !Number.isNaN(timestamp) && timestamp >= threshold;
  });
}

/**
 * Display metadata for one documented GitHub Events API type.
 */
interface EventTypeMeta {
  /** i18n key of the human-readable label. */
  i18nKey: string;
  /**
   * Material Symbols ligature name — collected into the icon subset
   * through this literal `icon: "…"` field.
   */
  icon: IconName;
}

/**
 * Label key + icon for every documented Events API type (the full set
 * as of 2026-10) — the single source of truth behind
 * `eventTypeI18nKey()` / `eventTypeIcon()` / `isKnownEventType()`.
 */
const EVENT_TYPE_META: Record<string, EventTypeMeta> = {
  CommitCommentEvent: {
    i18nKey: "text-github-event-commit-comment",
    icon: "comment",
  },
  CreateEvent: { i18nKey: "text-github-event-create", icon: "add_circle" },
  DeleteEvent: { i18nKey: "text-github-event-delete", icon: "delete" },
  DiscussionEvent: { i18nKey: "text-github-event-discussion", icon: "forum" },
  ForkEvent: { i18nKey: "text-github-event-fork", icon: "call_split" },
  GollumEvent: { i18nKey: "text-github-event-gollum", icon: "history_edu" },
  IssueCommentEvent: {
    i18nKey: "text-github-event-issue-comment",
    icon: "comment",
  },
  IssuesEvent: { i18nKey: "text-github-event-issues", icon: "adjust" },
  MemberEvent: { i18nKey: "text-github-event-member", icon: "group" },
  PublicEvent: { i18nKey: "text-github-event-public", icon: "public" },
  PullRequestEvent: {
    i18nKey: "text-github-event-pull-request",
    icon: "merge",
  },
  PullRequestReviewEvent: {
    i18nKey: "text-github-event-pull-request-review",
    icon: "fact_check",
  },
  PullRequestReviewCommentEvent: {
    i18nKey: "text-github-event-pull-request-review-comment",
    icon: "rate_review",
  },
  PushEvent: { i18nKey: "text-github-event-push", icon: "commit" },
  ReleaseEvent: { i18nKey: "text-github-event-release", icon: "new_releases" },
  WatchEvent: { i18nKey: "text-github-event-watch", icon: "star" },
};

/** Aggregate bucket key for unmapped event types ("Other"). */
export const OTHER_EVENT_TYPE = "Other";

/**
 * Whether an event type is part of the documented set.
 *
 * @param eventType - Raw event type from the API (e.g. "PushEvent").
 * @returns True when the type has its own label + icon.
 */
export function isKnownEventType(eventType: string): boolean {
  return Object.prototype.hasOwnProperty.call(EVENT_TYPE_META, eventType);
}

/**
 * Map a GitHub event type string to its i18n key.
 *
 * @param eventType - Raw event type from the API (e.g. "PushEvent").
 * @returns i18n key for the human-readable label.
 */
export function eventTypeI18nKey(eventType: string): string {
  return EVENT_TYPE_META[eventType]?.i18nKey || "text-github-event-other";
}

/**
 * Map a GitHub event type string to its Material Symbols ligature name.
 *
 * @param eventType - Raw event type from the API (e.g. "PushEvent").
 * @returns Icon name for `MaterialSymbol` (e.g. "commit").
 */
export function eventTypeIcon(eventType: string): IconName {
  return EVENT_TYPE_META[eventType]?.icon || "more_horiz";
}

/**
 * Whether an event is the duplicated "labeled" IssuesEvent — skipped
 * everywhere because "opened" is always present for the same issue.
 *
 * @param event - The raw GitHub event.
 * @returns True when the event should be skipped.
 */
function isLabeledDupe(event: GithubEvent): boolean {
  return event.type === "IssuesEvent" && event.payload?.action === "labeled";
}

/**
 * Filter the events feed to one event type (the bar-chart click
 * selection) — labeled dupes skipped, newest first.
 *
 * @param events - The window-trimmed feed.
 * @param eventType - Raw event type (e.g. "PushEvent").
 * @returns Matching events, reverse chronological.
 */
export function filterEventsByType(
  events: GithubEvent[],
  eventType: string,
): GithubEvent[] {
  return events
    .filter((event) => event.type === eventType && !isLabeledDupe(event))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * Filter the events feed to one UTC day (the line-chart click
 * selection) — labeled dupes skipped, newest first.
 *
 * @param events - The window-trimmed feed.
 * @param day - `YYYY-MM-DD` (UTC).
 * @returns Matching events, reverse chronological.
 */
export function filterEventsByDay(
  events: GithubEvent[],
  day: string,
): GithubEvent[] {
  return events
    .filter(
      (event) => event.created_at.slice(0, 10) === day && !isLabeledDupe(event),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * Filter the events feed to the unmapped ("Other") event types — the
 * aggregate bar's click selection: labeled dupes skipped, newest first.
 *
 * @param events - The window-trimmed feed.
 * @returns Events whose type has no dedicated label + icon.
 */
export function filterEventsByOther(events: GithubEvent[]): GithubEvent[] {
  return events
    .filter((event) => !isKnownEventType(event.type) && !isLabeledDupe(event))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// =========================================================================
// Composable
// =========================================================================

/**
 * Reactive GitHub events with computed activity statistics.
 *
 * The returned `events` ref is the raw API feed trimmed to the last
 * {@link ACTIVITY_WINDOW_DAYS} days; both computed stat sets derive
 * from it.
 *
 * @returns Shared reactive state — events array, computed stats,
 *          loading/error flags, and a refresh trigger.
 *
 * @example
 * const { events, stats, isLoading } = useGithubActivity();
 * // stats.value → [{ eventType: "PushEvent", count: 20, percentage: 67 }, ...]
 */
/**
 * Parse a `YYYY-MM-DD` day key into that day's local midnight.
 *
 * @param day - The key, as GitHub reports it (a UTC date).
 * @returns A date at 00:00 in the visitor's zone.
 */
function toLocalMidnight(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

/**
 * Format a date as a `YYYY-MM-DD` day key from its local fields.
 *
 * @param date - Any date.
 * @returns The key `toLocalMidnight` parses back.
 */
function toDayKey(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function useGithubActivity(): {
  /** Events of the last 30 days — the raw feed trimmed to the
   *  rolling window, or null if not yet fetched. */
  events: ComputedRef<GithubEvent[] | null>;
  /** Aggregated stats sorted by count descending. */
  stats: ComputedRef<ActivityStat[]>;
  /** Daily event counts for line chart (sorted by date ascending). */
  dailyStats: ComputedRef<DailyStat[]>;
  /** True while a fetch is in-flight. */
  isLoading: CachedFetchState<GithubEvent[]>["isLoading"];
  /** Error message from the last failed fetch, or null. */
  error: CachedFetchState<GithubEvent[]>["error"];
  /** Manually trigger a re-fetch. */
  refresh: CachedFetchState<GithubEvent[]>["refresh"];
  /** Full endpoint URL (refresh-dialog transparency). */
  url: CachedFetchState<GithubEvent[]>["url"];
  /** Cache timestamp of the current data, or null if never fetched. */
  fetchedAt: CachedFetchState<GithubEvent[]>["fetchedAt"];
  /** Upstream API id — the `CACHED_APIS` metadata key. */
  api: CachedFetchState<GithubEvent[]>["api"];
} {
  const {
    data: rawEvents,
    isLoading,
    error,
    refresh,
    url,
    fetchedAt,
    api,
  } = useGithubApi<GithubEvent[]>(EVENTS_URL, GITHUB_EVENTS_CACHE);

  // Public events ref — the raw feed trimmed to the rolling window
  const events = computed<GithubEvent[] | null>(() =>
    rawEvents.value === null ? null : filterRecentEvents(rawEvents.value),
  );

  const stats = computed<ActivityStat[]>(() => {
    if (!events.value || events.value.length === 0) return [];

    // Count each known event type, skipping noisy duplicates; unmapped
    // types collapse into the single "Other" bucket
    const counts: Record<string, number> = {};
    for (const event of events.value) {
      if (isLabeledDupe(event)) continue;
      const key = isKnownEventType(event.type) ? event.type : OTHER_EVENT_TYPE;
      counts[key] = (counts[key] || 0) + 1;
    }

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (total === 0) return [];

    return Object.entries(counts)
      .map(([eventType, count]) => ({
        eventType,
        count,
        percentage: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  });

  const dailyStats = computed<DailyStat[]>(() => {
    if (!events.value || events.value.length === 0) return [];

    const map: Record<string, number> = {};
    for (const event of events.value) {
      if (isLabeledDupe(event)) continue;
      const day = event.created_at.slice(0, 10);
      map[day] = (map[day] || 0) + 1;
    }

    const keys = Object.keys(map).sort();
    if (keys.length === 0) return [];

    // Build the full date range so days with zero events are
    // represented as { day, x, y: 0 } — Chart.js then dips to 0
    // instead of connecting across the gap. Each point sits at its
    // day's LOCAL midnight: the time scale rounds ticks to local
    // midnights and formats both the tick and the tooltip in local
    // time, so a UTC stamp would draw every point beside its label.
    const first = toLocalMidnight(keys[0]);
    const last = toLocalMidnight(keys[keys.length - 1]);

    const result: DailyStat[] = [];
    const cursor = new Date(first);
    while (cursor <= last) {
      const day = toDayKey(cursor);
      result.push({
        day,
        x: cursor.getTime(),
        y: map[day] || 0,
      });
      // Local date arithmetic: a DST day is 23 or 25 hours long, and
      // every point must stay on a local midnight.
      cursor.setDate(cursor.getDate() + 1);
    }

    return result;
  });

  return {
    events,
    stats,
    dailyStats,
    isLoading,
    error,
    refresh,
    url,
    fetchedAt,
    api,
  };
}
