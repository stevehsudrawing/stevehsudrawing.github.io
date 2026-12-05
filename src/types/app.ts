/**
 * Application-wide shared types.
 * Centralises string literal types, enums, and constants
 * that are used across multiple modules.
 */

// =========================================================================
// String literal types
// =========================================================================

/** Supported language codes. */
export type Lang = "en" | "zh-Hans" | "zh-Hant";

/** User-selectable theme choices. */
export type ThemeChoice = "auto" | "light" | "dark";

/** Effective (resolved) theme - always light or dark. */
export type EffectiveTheme = "light" | "dark";

/**
 * Responsive breakpoint tiers aligned with Bootstrap's md / xl / xxl
 * thresholds.
 */
export type Breakpoint = "mobile" | "tablet" | "desktop" | "wide-desktop";

// =========================================================================
// Toast kinds
// =========================================================================

/** Toast kind — selects the BToast variant and the progress-bar color. */
export const enum ToastType {
  Success = "success",
  Error = "error",
  Warning = "warning",
}

// =========================================================================
// localStorage keys
// =========================================================================

export const enum StorageKey {
  Theme = "theme",
  Lang = "lang",
  /** One-time marker: the legacy auto-written default was cleaned up. */
  LangMigrated = "langMigrated",
  OpenInNewTab = "openInNewTab",
  EnableAnimations = "enableAnimations",
  EnableSwiper = "enableSwiper",
  /** Cached GitHub profile data (JSON-serialized CacheEntry<GithubUser>). */
  GithubProfile = "githubProfile",
  /** Cached GitHub events data (JSON-serialized CacheEntry<GithubEvent[]>). */
  GithubEvents = "githubEvents",
  /** Cached GitHub commits data (JSON-serialized CacheEntry<GithubCommit[]>). */
  GithubCommits = "githubCommits",
  /** Cached Minecraft profile data (JSON-serialized CacheEntry<MinecraftProfile>). */
  MinecraftProfile = "minecraftProfile",
}

// =========================================================================
// Link-card data (used by Vue components and the build-time builder)
// =========================================================================

import type { HastNode } from "./hast.ts";

/** Link-card descriptor — a single card with icon, link title, and description. */
export type LinkCardData =
  | {
      /** i18n key suffix: `t("text-" + id)` for the title text + icon alt. */
      id: string;
      /** Available (default) — the title is a link. */
      available?: true;
      /** Card icon — typed image (was `icon?: HastNode`). */
      icon?: TypeAwareImageProps;
      /** Title link (was `title?: HastNode`; renamed `titleLink`). */
      titleLink: TypeAwareLinkProps;
      /** Complex HAST — unchanged. */
      description?: HastNode | null;
    }
  | {
      /** i18n key suffix: `t("text-" + id)` for the title text + icon alt. */
      id: string;
      /** Unavailable — card is dimmed; the title renders as plain text. */
      available: false;
      /** Card icon — typed image (was `icon?: HastNode`). */
      icon?: TypeAwareImageProps;
      /** Complex HAST — unchanged. */
      description?: HastNode | null;
    };

/** Link-card group descriptor — a titled section containing multiple link cards. */
export interface LinkCardGroupData {
  /** i18n key suffix for the group title (`t("text-" + id)`). */
  id: string;
  /** HAST root node for the group description. */
  description?: HastNode | null;
  /** Array of link cards within this group. */
  contents: LinkCardData[];
}

/** Link-button descriptor for a single button in a button group. */
export interface LinkButtonData {
  /** i18n key suffix for the icon alt (`t("text-" + id)`). */
  id: string;
  /** Unified link (was `externalLink` + `linkHref`). */
  link: TypeAwareLinkProps;
  /** Icon — typed image (was `iconProps: HastProperties`, renamed). */
  icon: TypeAwareImageProps;
  /** When true, the button gets btn-primary styling. */
  primary?: boolean;
  /** When true, the URL is a personal profile listed in JSON-LD `sameAs`. */
  sameAs?: boolean;
}

/** Link-button-group descriptor — a set of buttons with a group ID. */
export interface LinkButtonGroupData {
  /** Matches the data-group-id attribute on the injection placeholder. */
  groupId: string;
  /** Array of button definitions within this group. */
  buttons: LinkButtonData[];
}

// =========================================================================
// Picture registry & group pool
// =========================================================================

/**
 * Identity keys owned by the picture registry — the picture's own
 * information (sources, feature flags, alt / title / message, related
 * link, aspect ratio).  Display keys (`width`, `height`, `class`,
 * `loading`, `fetchpriority`, `showAltButton`, `previewable`) stay with
 * the consumer that renders the picture.
 */
/**
 * License tier of a displayed picture.
 *
 * `public/images/README.md` owns the tiers; the registry mirrors the one
 * an entry belongs to, so a lightbox can name the terms the picture is
 * shown under.  `restricted` is the restricted works' license,
 * `cc-by-nc-4.0` is CC BY-NC 4.0.
 */
export type PictureLicense = "restricted" | "cc-by-nc-4.0";

export interface RegistryPictureProps {
  /** Structured multi-format source map (the registry owns the sources). */
  srcMap: PictureSrcMap;
  /** Feature flags driving theme / language resolution on `srcMap`. */
  feature?: ImgFeature[];
  /** Alt text — falls back to `text-<id>-alt` when omitted. */
  alt?: string;
  /** Title — falls back to `text-<id>-title` when omitted or empty. */
  title?: string;
  /** Short message — falls back to `text-<id>-message`. */
  message?: string;
  /** Typed link back to a related page or section. */
  relatedLink?: TypeAwareLinkProps;
  /** Explicit width ÷ height ratio, e.g. 3:4 → 0.75 (card placeholder). */
  aspectRatio?: number;
  /**
   * License tier the picture is published under.  Omitting it means
   * `restricted` — the images notice's own rule, since only the works
   * listed under CC BY-NC 4.0 are the exception.  The resolver derives
   * `.no-copy` from the tier, and both lightboxes name it in the header.
   */
  license?: PictureLicense;
}

/** One picture in `src/configs/picture-registry.json`. */
export interface RegistryPictureEntry {
  /**
   * Unique picture id — the `text-<id>-*` i18n suffix, the group pool's
   * reference and the `?picId=` lightbox target.
   */
  id: string;
  /** The picture's identity (sources + own metadata). */
  pictureProps: RegistryPictureProps;
}

/**
 * Consumer overrides applied on top of a registry entry — display keys
 * plus optional refinements.  `relatedLink` is shallow-merged into the
 * registry's link (so a caller adds a flag like `noQRCode` without
 * repeating the href); every other key replaces it.  `srcMap` is not
 * overridable — the registry owns the sources.
 */
export type PicturePropsOverride = Omit<
  Partial<FeatureAwarePictureProps>,
  "srcMap" | "relatedLink"
> & {
  /** Shallow-merged into the registry's link (add flags or change href). */
  relatedLink?: Partial<TypeAwareLinkProps>;
};

/** A picture group — one entry of `src/configs/picture-groups.json`. */
export interface DisplayPictureGroupData {
  /**
   * i18n key suffix for the SectionHeading title (`t("text-" + id)`)
   * plus the stable, language-independent anchor id.
   */
  id: string;
  /** HAST node for the group description (rendered like LinkCardGroup). */
  description?: HastNode | null;
  /**
   * Uniform width ÷ height ratio of every picture in the group (e.g.
   * 1 = square, 0.75 = 3:4 portrait).  The convention requires all
   * members to share it; a mismatching value or registry ratio is
   * rejected.  Consumed by the gallery cards (placeholder reservation)
   * and the grid layout.
   */
  aspectRatio: number;
  /**
   * Pages that render this group (e.g. `["gallery"]`).  The runtime
   * ignores it; the build filters by it (unknown names are rejected).
   */
  pages: string[];
  /** Picture ids resolved through the registry (order = render order). */
  contents: string[];
}

// =========================================================================
// Vue component properties
// =========================================================================

// -------------------------------------------------------------------------
// Image feature flags
// -------------------------------------------------------------------------

/** Valid image feature flags for FeatureAwarePicture. */
export type ImgFeature = "follow-theme" | "follow-language";

// -------------------------------------------------------------------------
// Responsive image source maps
// -------------------------------------------------------------------------

/**
 * Language-keyed string (URL or text resource — picture sources, markdown
 * content, documentation links) — keys derived from `Lang`.  `en` is
 * required — it is the ultimate fallback when a language variant is not
 * specified.
 */
export type LanguageAwareString = {
  en: string;
} & Partial<Record<Exclude<Lang, "en">, string>>;

/**
 * Theme-keyed image source map.
 * `light` is required — it is the ultimate fallback when a dark variant
 * is not specified.
 */
export interface ThemeAwareImgSrcMap {
  light: LanguageAwareString;
  dark?: LanguageAwareString;
}

/**
 * Format-keyed source map for `<picture>` element.
 * `webp` is required (browser baseline requirement); `avif` is optional.
 * When `avif` is present, the component renders a `<picture>` with both
 * `<source>` elements; otherwise a bare `<img>` is rendered.
 */
export interface PictureSrcMap {
  webp: ThemeAwareImgSrcMap;
  avif?: ThemeAwareImgSrcMap;
}

// -------------------------------------------------------------------------
// ColoredImg props
// -------------------------------------------------------------------------

/** Props for the ColoredImg component (CSS mask + tint rendering). */
export interface ColoredImgProps {
  /** Mask image source (the SVG/PNG shape). */
  src: string;
  /** CSS variable name for the tint color (e.g. "shlh-primary-text"). */
  colorVar: string;
  /** Alt text (pre-resolved from i18n). */
  alt: string;
  /** Image width. */
  width?: number;
  /** Image height. */
  height?: number;
  /** Additional CSS classes. */
  class?: string;
  /** Native lazy loading. */
  loading?: "lazy" | "eager";
}

// -------------------------------------------------------------------------
// FeatureAwarePicture props (unified — replaces FeatureAwareImgProps + HeroImageProps)
// -------------------------------------------------------------------------

/** Props for the FeatureAwarePicture component — the sole non-colored image component. */
export interface FeatureAwarePictureProps {
  /**
   * Static src URL.
   * Use for plain images (GitHub avatars, external favicons, etc.).
   * Mutually exclusive with `srcMap`.
   */
  src?: string;
  /**
   * Structured multi-format source map.
   * Use with `feature` for theme/language-aware resolution.
   * Mutually exclusive with `src`.
   */
  srcMap?: PictureSrcMap;
  /** Feature flags — drive theme/language resolution on `srcMap`. */
  feature?: ImgFeature[];
  /** Alt text (pre-resolved from i18n).  Optional — the img may omit it. */
  alt?: string;
  /** Image width. */
  width?: number;
  /** Image height. */
  height?: number;
  /**
   * Explicit width/height ratio (width ÷ height), e.g. 3:4 → 0.75.
   * Reserves layout space before the image loads (native lazy
   * loading).  Mutually exclusive with `width`/`height`; rendered as
   * CSS `aspect-ratio` — a progressive enhancement (browsers without
   * it show today's no-slot behavior).
   */
  aspectRatio?: number;
  /** Additional CSS classes for the img element. */
  class?: string;
  /** fetchpriority attribute (e.g. "high" for hero images). */
  fetchpriority?: "high" | "low" | "auto";
  /** Native lazy loading. */
  loading?: "lazy" | "eager";
  /**
   * Render the overlay ALT button at the bottom-left corner.  The button
   * opens a popover showing this image's `alt` text as the description;
   * it is only rendered when `alt` is non-empty.
   */
  showAltButton?: boolean;
  /**
   * Render the overlay preview button at the bottom-right corner.  Only
   * the button triggers the preview — the image itself stays inert; the
   * click opens the single-image viewer with these props.
   */
  previewable?: boolean;
  /**
   * Picture title (pre-resolved from i18n).  NEVER rendered on the
   * `<img>`: it feeds the ALT popover header and the lightbox headers,
   * falling back to the generic `text-image-description` /
   * `text-image-preview` label when it is absent or empty.
   */
  title?: string;
  /**
   * Short message rendered as the ALT popover's secondary line (when
   * non-empty) — its only consumer; the single-image lightbox no longer renders
   * it under the stage.
   */
  message?: string;
  /**
   * Typed link back to a related page or section, rendered by the
   * single-image and group lightbox footers.
   * `FeatureAwarePicture` itself never renders it.
   */
  relatedLink?: TypeAwareLinkProps;
  /**
   * Registry id of the picture — carried for the lightbox (the opener
   * writes it to `?picId=`), never rendered on the `<img>`.
   */
  pictureId?: string;
  /**
   * Owning group lightbox id — when set (with a non-empty
   * `pictureId`), the preview button opens the GROUP viewer at this
   * picture instead of the single-image viewer.  A consumer display
   * key, never part of the registry (a picture may belong to several
   * groups).
   */
  previewGroupId?: string;
}

// -------------------------------------------------------------------------
// TypeAwareImage props
// -------------------------------------------------------------------------

/** A display image that is either a FeatureAwarePicture or a ColoredImg. */
export type TypeAwareImageProps =
  | { type: "picture"; imgProps: FeatureAwarePictureProps }
  | { type: "colored-img"; imgProps: ColoredImgProps };

// -------------------------------------------------------------------------
// Sticker props (shared by StickerSection and StickerModal)
// -------------------------------------------------------------------------

/** Sticker descriptor shared by StickerSection and StickerModal. */
export interface StickerProps {
  /** Sticker filename stem — derives AVIF/WebP paths for light/dark. */
  stickerId: string;
  /** Optional plain-text line/caption below the sticker. */
  caption?: string;
}

// -------------------------------------------------------------------------
// Navbar item types (shared by AppNavbar and OffcanvasNav)
// -------------------------------------------------------------------------

/** A direct navbar link (`internal` SPA navigation unless `linkType` says otherwise). */
export interface NavLinkItem {
  type: "link";
  href: string;
  i18nKey: string;
  /** Link type — defaults to `internal`; a sub-site entry uses `static`. */
  linkType?: TypeAwareLinkProps["type"];
}

// -------------------------------------------------------------------------
// TypeAwareLink props
// -------------------------------------------------------------------------

/** Props for the TypeAwareLink component — smart link with type-aware behavior. */
export interface TypeAwareLinkProps {
  /** Target URL. */
  href: string;
  /** Link type — determines click behavior. */
  type: "external" | "internal" | "email" | "anchor" | "static";
  /** Optional icon for the ExternalLinkConfirmModal (external links). */
  icon?: TypeAwareImageProps | null;
  /** Hide the QR-code button in ExternalLinkConfirmModal. */
  noQRCode?: boolean;
  /** Hide the type indicator icon (arrow / envelope / paragraph). */
  hideIndicator?: boolean;
  /**
   * Do not apply the `.link` class — removes the sweeping hover
   * underline.  Set on button-styled links (`btn`), where the
   * text-link affordance must not appear.
   */
  noUnderline?: boolean;
}

// =========================================================================
// GitHub API data
// =========================================================================

/**
 * Subset of GitHub's `GET /users/{username}` response.
 * Only includes fields that are displayed in the UI.
 */
export interface GithubUser {
  /** GitHub login (username). */
  login: string;
  /** URL to the user's avatar image. */
  avatar_url: string;
  /** URL to the user's GitHub profile page. */
  html_url: string;
  /** Display name (may be null if not set). */
  name: string | null;
  /** User's bio / description. */
  bio: string | null;
  /** User's location. */
  location: string | null;
  /** Number of public repositories. */
  public_repos: number;
  /** Number of followers. */
  followers: number;
  /** Number of users the user is following. */
  following: number;
}

/** A single event from the GitHub Events API (GET /users/{username}/events/public). */
export interface GithubEvent {
  /** Event id (may be absent in stale caches). */
  id?: string;
  /** Event type (e.g. "PushEvent", "WatchEvent"). */
  type: string;
  /** ISO 8601 timestamp of when the event was created. */
  created_at: string;
  /** Repository the event occurred on. */
  repo: {
    name: string;
  };
  /** Event-specific payload (shape varies by event type). */
  payload: {
    action?: string;
    /** PushEvent: total number of commits in the push. */
    size?: number;
    /** CreateEvent / DeleteEvent: "branch" or "tag". */
    ref_type?: string;
    /** IssueEvents / IssueCommentEvent: the referenced issue. */
    issue?: {
      number?: number;
      title?: string;
      html_url?: string;
    };
    [key: string]: unknown;
  };
}

/**
 * A single commit from the GitHub Commits API
 * (GET /repos/{owner}/{repo}/commits).  Only the consumed subset.
 */
export interface GithubCommit {
  /** Full commit SHA. */
  sha: string;
  /** URL of the commit page on GitHub. */
  html_url: string;
  /** Commit payload — message and authoring date. */
  commit: {
    /** Raw commit message (title line + optional body). */
    message: string;
    /** Author metadata. */
    author: {
      /** Author name. */
      name: string;
      /** ISO 8601 authoring timestamp. */
      date: string;
    };
  };
  /** GitHub user (null when the authoring email maps to no account). */
  author: {
    /** GitHub login. */
    login: string;
  } | null;
}

/** Aggregated count for a single GitHub event type (used by bar chart). */
export interface ActivityStat {
  /**
   * Event type key — a raw API type (e.g. "PushEvent"), or the aggregate
   * `"Other"` bucket for unmapped types.
   */
  eventType: string;
  /** Number of occurrences of this event type. */
  count: number;
  /** Percentage of total events (0–100). */
  percentage: number;
}

/** Daily event count data point for Chart.js time-series line chart. */
export interface DailyStat {
  /** The UTC day the events belong to, as `YYYY-MM-DD`. */
  day: string;
  /** That day's local midnight as a millisecond timestamp. */
  x: number;
  /** Number of events on that day. */
  y: number;
}

// =========================================================================
// Minecraft profile (playerdb.co relay)
// =========================================================================

/**
 * Consumed subset of the playerdb.co player object
 * (`GET /api/player/minecraft/{uuid}` → `data.player`).
 * The shared SWR cache stores exactly this selected shape.
 */
export interface MinecraftProfile {
  /** Current in-game username. */
  username: string;
  /** Undashed UUID (32 hex characters). */
  raw_id: string;
  /** Skin texture URL (https) on `textures.minecraft.net`. */
  skin_texture: string;
  /** Cape texture URL, or null when the account wears no cape. */
  cape_texture: string | null;
}

// =========================================================================
// Cached external APIs
// =========================================================================

/**
 * Upstream APIs behind the site's cached fetch endpoints — the metadata
 * registry (`configs/cached-apis.ts`) is keyed by these ids.
 */
export type CachedApiId = "github-rest" | "playerdb";

// =========================================================================
// Modal stack
// =========================================================================

/** Props for ExternalLinkConfirmModal — stored in a modal-stack item. */
export interface ExternalLinkConfirmModalProps {
  /** External URL the user is about to visit. */
  url: string;
  /** Optional icon for the link (picture or colored). */
  icon: TypeAwareImageProps | null;
  /** Hide the "Show QR Code" button. */
  hideQR: boolean;
}

/** Props for QRCodeModal — stored in a modal-stack item. */
export interface QRCodeModalProps {
  /** URL encoded in the QR code. */
  url: string;
  /** Optional centre overlay icon (picture or colored). */
  icon: TypeAwareImageProps | null;
  /** Hide the "Open Link" button. */
  hideOpenLink: boolean;
}

/**
 * Filter descriptor for the events modal — how the list was selected on
 * the chart: a clicked bar (one event type, or the aggregate "Other"
 * bucket) or a clicked point (one UTC day).  The modal derives its rows
 * from the live feed via this filter, so a refresh updates the list in
 * place.
 */
export type GithubEventsFilter =
  | { kind: "type"; eventType: string }
  | { kind: "other" }
  | { kind: "day"; day: string };

/** Props for GithubEventsModal — stored in a modal-stack item. */
export interface GithubEventsModalProps {
  /** Modal title (event-type label or formatted date). */
  title: string;
  /** Filter applied to the live events feed. */
  filter: GithubEventsFilter;
}

/** Props for RefreshWarningModal — stored in a modal-stack item. */
export interface RefreshWarningModalProps {
  /** Cached API being refreshed — resolves the name + docs link. */
  apiId: CachedApiId;
  /** Exact request URL about to be sent (shown for transparency). */
  url: string;
  /** Cache timestamp of the displayed data (null = never fetched). */
  fetchedAt: number | null;
  /** Performs the re-fetch; resolves true on success (toast gate). */
  refresh: () => Promise<boolean>;
}

/** Props for PictureGroupViewerModal — stored in a modal-stack item. */
export interface PictureGroupViewerModalProps {
  /**
   * Group id — the viewer writes it to `?picGroupId=` while the active
   * picture follows in `?picId=`.
   */
  groupId: string;
  /**
   * Picture ids of the group — the viewer navigates within this list
   * (prev/next, keyboard arrows, touch swipe) and resolves each
   * picture's props through the registry.
   */
  contents: string[];
  /** Id of the picture to display initially (deep-link target). */
  currentId: string;
}

/** Props for PictureViewerModal (single-image mode) — modal-stack item. */
export interface PictureViewerModalProps {
  /**
   * Display props of the single picture to show — the picture's whole
   * metadata travels in this object (`alt` / `title` / `message` /
   * `relatedLink`).  The stage owns the rendered size and styling:
   * `class` / `aspectRatio` / `width` / `height` are stripped by the
   * viewer before rendering.
   */
  img: FeatureAwarePictureProps;
}

/** Props for StickerModal — stored in a modal-stack item. */
export interface StickerModalProps {
  /** Sticker id override; omitted = a random pool member is picked. */
  stickerId?: string;
}

/** Modal component identifiers in the modal stack. */
export type ModalId =
  | "external-link"
  | "qr-code"
  | "github-events"
  | "picture-group-viewer"
  | "picture-viewer"
  | "settings"
  | "reset-warning"
  | "refresh-warning"
  | "sticker"
  | "changelog"
  | "skin-viewer";

/**
 * Modal stack entry — discriminated union keyed by `id`.
 * Narrowing `item.id` also narrows `item.props`.
 * `settings`, `reset-warning`, `changelog` and `skin-viewer` are
 * prop-less.
 */
export type ModalStackItem =
  | { id: "external-link"; props: ExternalLinkConfirmModalProps }
  | { id: "qr-code"; props: QRCodeModalProps }
  | { id: "github-events"; props: GithubEventsModalProps }
  | { id: "picture-group-viewer"; props: PictureGroupViewerModalProps }
  | { id: "picture-viewer"; props: PictureViewerModalProps }
  | { id: "settings"; props: null }
  | { id: "reset-warning"; props: null }
  | { id: "refresh-warning"; props: RefreshWarningModalProps }
  | { id: "sticker"; props: StickerModalProps | null }
  | { id: "changelog"; props: null }
  | { id: "skin-viewer"; props: null };
