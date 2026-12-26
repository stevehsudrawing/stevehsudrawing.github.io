/**
 * GitHub commits composable — wraps useGithubApi for the repository
 * commits endpoint (the site changelog modal).
 *
 * Endpoint: GET /repos/{GITHUB_REPO}/commits?per_page=20
 * Cache: 1-hour stale-while-revalidate (via useGithubApi).
 *
 * Lazy contract: the changelog modal is always mounted, so it must
 * NOT call this at page load.  The modal calls it on its first open;
 * the shared cache then serves reopens instantly.
 */

import { GITHUB_REPO } from "../../../configs/site-meta";
import { GITHUB_COMMITS_CACHE } from "../../platform/storage";
import type { GithubCommit } from "../../types/app";
import type { CachedFetchState } from "../core/useCachedFetch";
import { useGithubApi } from "./useGithubApi";

// =========================================================================
// Constants
// =========================================================================

/** Latest commits of the site repository (20 rows for the modal). */
const COMMITS_URL = `https://api.github.com/repos/${GITHUB_REPO}/commits?per_page=20`;

// =========================================================================
// Composable
// =========================================================================

/**
 * Reactive latest-commits state for the site changelog modal.
 *
 * @returns Shared reactive state — the commits array, loading/error
 *          flags, and a refresh trigger.
 *
 * @example
 * const { commits, isLoading, error, refresh } = useGithubCommits();
 */
export function useGithubCommits(): {
  /** Latest commits (newest first), or null if not yet fetched. */
  commits: CachedFetchState<GithubCommit[]>["data"];
  /** True while a fetch is in-flight. */
  isLoading: CachedFetchState<GithubCommit[]>["isLoading"];
  /** Error message from the last failed fetch, or null. */
  error: CachedFetchState<GithubCommit[]>["error"];
  /** Manually trigger a re-fetch. */
  refresh: CachedFetchState<GithubCommit[]>["refresh"];
  /** Full endpoint URL (refresh-dialog transparency). */
  url: CachedFetchState<GithubCommit[]>["url"];
  /** Cache timestamp of the current data, or null if never fetched. */
  fetchedAt: CachedFetchState<GithubCommit[]>["fetchedAt"];
  /** Upstream API id — the `CACHED_APIS` metadata key. */
  api: CachedFetchState<GithubCommit[]>["api"];
} {
  const { data, isLoading, error, refresh, url, fetchedAt, api } = useGithubApi<
    GithubCommit[]
  >(COMMITS_URL, GITHUB_COMMITS_CACHE);
  return { commits: data, isLoading, error, refresh, url, fetchedAt, api };
}
