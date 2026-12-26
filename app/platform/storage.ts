/**
 * Storage platform module — the single entry point for ALL localStorage
 * access in the application.
 *
 * MANDATORY CONSTRAINT: every localStorage key MUST have a typed
 * getter/setter accessor pair here.  Raw localStorage usage outside
 * this module is forbidden.
 *
 * Conventions:
 * - String preferences (theme, lang) -> stored as plain strings
 * - Boolean preferences              -> stored as "true" / "false"
 * - Cached API data                  -> stored as JSON (CacheEntry<T>)
 * - All accessors validate on read and fail closed to a safe default.
 */

import { DEFAULT_LANG, LANGUAGE_LIST } from "../../configs/language-list";
import type {
  GithubCommit,
  GithubEvent,
  GithubUser,
  Lang,
  MinecraftProfile,
  ThemeChoice,
} from "../types/app";
import { StorageKey } from "../types/app";

// =========================================================================
// Low-level primitives (private)
// =========================================================================

/** Read a raw string value; null when missing or storage is unavailable. */
function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    // localStorage disabled (private mode) — treat as missing
    return null;
  }
}

/**
 * Write a raw string value, or remove the key when the value is null,
 * swallowing storage errors (quota/private mode).
 */
function writeRaw(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // localStorage full or disabled — silently ignore
  }
}

// =========================================================================
// Cache entry types (shared with useCachedFetch)
// =========================================================================

/** Wrapper stored in localStorage alongside each API response. */
export interface CacheEntry<T> {
  /** The API response data. */
  data: T;
  /** `Date.now()` when the data was fetched. */
  fetchedAt: number;
}

/** Accessor pair for one API cache key. */
export interface CacheAccessor<T> {
  /** StorageKey string — identity for useCachedFetch's singleton maps. */
  key: string;
  /** Read the cache entry (null on miss / corruption). */
  read: () => CacheEntry<T> | null;
  /** Persist freshly fetched data with a new timestamp. */
  write: (data: T) => void;
}

// =========================================================================
// Theme
// =========================================================================

/** Valid theme choices — the single source of truth (also used by theme.ts). */
export const SUPPORTED_THEMES: readonly string[] = ["auto", "light", "dark"];

/** Read the stored theme preference (default: "auto"). */
export function getStoredTheme(): ThemeChoice {
  const raw = readRaw(StorageKey.Theme);
  return raw !== null && SUPPORTED_THEMES.includes(raw)
    ? (raw as ThemeChoice)
    : "auto";
}

/** Persist the theme preference. */
export function setStoredTheme(choice: ThemeChoice): void {
  if (SUPPORTED_THEMES.includes(choice)) {
    writeRaw(StorageKey.Theme, choice);
  }
}

// =========================================================================
// Language
// =========================================================================

/** Read the stored language code (default: DEFAULT_LANG). */
export function getStoredLang(): Lang {
  const raw = readRaw(StorageKey.Lang);
  const match = LANGUAGE_LIST.find((lang) => lang.code === raw);
  return match ? match.code : DEFAULT_LANG;
}

/**
 * Persist the language preference (canonical codes only), or remove it
 * when `lang` is null.
 */
export function setStoredLang(lang: Lang | null): void {
  if (lang !== null && !LANGUAGE_LIST.some((entry) => entry.code === lang)) {
    return;
  }
  writeRaw(StorageKey.Lang, lang);
}

// =========================================================================
// Boolean preferences
// =========================================================================

/** Read the open-in-new-tab preference (default: true). */
export function getStoredOpenInNewTab(): boolean {
  const raw = readRaw(StorageKey.OpenInNewTab);
  return raw === "true" ? true : raw === "false" ? false : true;
}

/** Persist the open-in-new-tab preference. */
export function setStoredOpenInNewTab(value: boolean): void {
  writeRaw(StorageKey.OpenInNewTab, value ? "true" : "false");
}

/** Read the enable-animations preference (default: true). */
export function getStoredEnableAnimations(): boolean {
  const raw = readRaw(StorageKey.EnableAnimations);
  return raw === "true" ? true : raw === "false" ? false : true;
}

/** Persist the enable-animations preference. */
export function setStoredEnableAnimations(value: boolean): void {
  writeRaw(StorageKey.EnableAnimations, value ? "true" : "false");
}

/** Read the enable-Swiper preference (default: true). */
export function getStoredEnableSwiper(): boolean {
  const raw = readRaw(StorageKey.EnableSwiper);
  return raw === "true" ? true : raw === "false" ? false : true;
}

/** Persist the enable-Swiper preference. */
export function setStoredEnableSwiper(value: boolean): void {
  writeRaw(StorageKey.EnableSwiper, value ? "true" : "false");
}

// =========================================================================
// Language migration marker
// =========================================================================

/** Read the one-time language-migration marker (default: false). */
export function getStoredLangMigrated(): boolean {
  return readRaw(StorageKey.LangMigrated) === "true";
}

/** Persist the one-time language-migration marker. */
export function setStoredLangMigrated(value: boolean): void {
  writeRaw(StorageKey.LangMigrated, value ? "true" : "false");
}

// =========================================================================
// API caches
// =========================================================================

/** Read a JSON cache entry for one API cache key. */
function readCacheEntry<T>(key: string): CacheEntry<T> | null {
  const raw = readRaw(key);
  if (raw === null) return null;
  try {
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (
      !entry ||
      typeof entry.fetchedAt !== "number" ||
      entry.data === undefined
    ) {
      return null;
    }
    return entry;
  } catch {
    // Corrupted JSON — treat as cache miss
    return null;
  }
}

/** Write a JSON cache entry for one API cache key. */
function writeCacheEntry<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = { data, fetchedAt: Date.now() };
  writeRaw(key, JSON.stringify(entry));
}

/** GitHub profile cache accessor for useGithubApi(). */
export const GITHUB_PROFILE_CACHE: CacheAccessor<GithubUser> = {
  key: StorageKey.GithubProfile,
  read: (): CacheEntry<GithubUser> | null =>
    readCacheEntry<GithubUser>(StorageKey.GithubProfile),
  write: (data: GithubUser): void => {
    writeCacheEntry(StorageKey.GithubProfile, data);
  },
};

/** GitHub events cache accessor for useGithubApi(). */
export const GITHUB_EVENTS_CACHE: CacheAccessor<GithubEvent[]> = {
  key: StorageKey.GithubEvents,
  read: (): CacheEntry<GithubEvent[]> | null =>
    readCacheEntry<GithubEvent[]>(StorageKey.GithubEvents),
  write: (data: GithubEvent[]): void => {
    writeCacheEntry(StorageKey.GithubEvents, data);
  },
};

/** GitHub commits cache accessor for useGithubApi(). */
export const GITHUB_COMMITS_CACHE: CacheAccessor<GithubCommit[]> = {
  key: StorageKey.GithubCommits,
  read: (): CacheEntry<GithubCommit[]> | null =>
    readCacheEntry<GithubCommit[]>(StorageKey.GithubCommits),
  write: (data: GithubCommit[]): void => {
    writeCacheEntry(StorageKey.GithubCommits, data);
  },
};

/** Minecraft profile cache accessor for useMinecraftProfile(). */
export const MINECRAFT_PROFILE_CACHE: CacheAccessor<MinecraftProfile> = {
  key: StorageKey.MinecraftProfile,
  read: (): CacheEntry<MinecraftProfile> | null =>
    readCacheEntry<MinecraftProfile>(StorageKey.MinecraftProfile),
  write: (data: MinecraftProfile): void => {
    writeCacheEntry(StorageKey.MinecraftProfile, data);
  },
};
