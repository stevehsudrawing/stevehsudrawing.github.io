/**
 * Generated route inventory — the one typed record of which pages this site
 * builds, their canonical paths, aliases, rendering components and roles.
 * Content, metadata and redirect behavior stay with their owning modules.
 */

/** Role of one standalone document in the output contract. */
export type StandaloneRole = "error" | "redirect";

/** Route facts for one of the full application pages. */
export interface FullPageRoute {
  /** Discriminator for the full application shell. */
  readonly kind: "page";
  /** Stable page-meta key and full-page route name. */
  readonly name: string;
  /** Canonical public path at the site root. */
  readonly path: string;
  /** Additional paths served by this page. */
  readonly aliases: readonly string[];
  /** Vue component file name under `app/pages/`. */
  readonly component: string;
}

/** Route facts for one document rendered without the application runtime. */
export interface StandaloneRoute {
  /** Discriminator for a standalone document route. */
  readonly kind: "standalone";
  /** Whether the document is an error page or a redirect notice. */
  readonly role: StandaloneRole;
  /** Canonical public path at the site root. */
  readonly path: string;
  /** Vue component file name under `app/standalone/pages/`. */
  readonly component: string;
}

/** Every kind of generated route in the site inventory. */
export type SiteRoute = FullPageRoute | StandaloneRoute;

/** Full pages first, followed by errors and then redirects. */
export const SITE_ROUTES = [
  {
    kind: "page",
    name: "index",
    path: "/",
    aliases: ["/index.html"],
    component: "IndexPage.vue",
  },
  {
    kind: "page",
    name: "about",
    path: "/about.html",
    aliases: [],
    component: "AboutPage.vue",
  },
  {
    kind: "page",
    name: "artworks-and-videos",
    path: "/artworks-and-videos.html",
    aliases: [],
    component: "ArtworksPage.vue",
  },
  {
    kind: "page",
    name: "gallery",
    path: "/gallery.html",
    aliases: [],
    component: "GalleryPage.vue",
  },
  {
    kind: "page",
    name: "blogs-and-sponsor",
    path: "/blogs-and-sponsor.html",
    aliases: [],
    component: "BlogsPage.vue",
  },
  {
    kind: "page",
    name: "chatting",
    path: "/chatting.html",
    aliases: [],
    component: "ChattingPage.vue",
  },
  {
    kind: "page",
    name: "softwares",
    path: "/softwares.html",
    aliases: [],
    component: "SoftwaresPage.vue",
  },
  {
    kind: "standalone",
    role: "error",
    path: "/403.html",
    component: "ForbiddenPage.vue",
  },
  {
    kind: "standalone",
    role: "error",
    path: "/404.html",
    component: "NotFoundPage.vue",
  },
  {
    kind: "standalone",
    role: "error",
    path: "/error-javascript-disabled.html",
    component: "JavaScriptDisabledPage.vue",
  },
  {
    kind: "standalone",
    role: "error",
    path: "/error-offline.html",
    component: "OfflinePage.vue",
  },
  {
    kind: "standalone",
    role: "error",
    path: "/error-unsupported-browser.html",
    component: "UnsupportedBrowserPage.vue",
  },
  {
    kind: "standalone",
    role: "redirect",
    path: "/copyright-notice.html",
    component: "CopyrightNoticePage.vue",
  },
  {
    kind: "standalone",
    role: "redirect",
    path: "/worldview.html",
    component: "WorldviewPage.vue",
  },
] as const satisfies readonly SiteRoute[];

/** Full-page route entries as declared in the inventory. */
export type FullPageRouteEntry = Extract<
  (typeof SITE_ROUTES)[number],
  { kind: "page" }
>;

/** Standalone route entries as declared in the inventory. */
export type StandaloneRouteEntry = Extract<
  (typeof SITE_ROUTES)[number],
  { kind: "standalone" }
>;

/** Full-page names derived from the route inventory, in route order. */
export type PageName = FullPageRouteEntry["name"];

/**
 * Check whether a route is one of the full application pages.
 *
 * @param route - Route entry from the unified inventory.
 * @returns True when the entry is a full page.
 */
function isFullPageRoute(route: SiteRoute): route is FullPageRouteEntry {
  return route.kind === "page";
}

/**
 * Check whether a route is one of the standalone documents.
 *
 * @param route - Route entry from the unified inventory.
 * @returns True when the entry is a standalone document.
 */
function isStandaloneRoute(route: SiteRoute): route is StandaloneRouteEntry {
  return route.kind === "standalone";
}

/** Full application pages in route order. */
export const FULL_PAGE_ROUTES: readonly FullPageRouteEntry[] =
  SITE_ROUTES.filter(isFullPageRoute);

/** Standalone error and redirect documents in route order. */
export const STANDALONE_ROUTES: readonly StandaloneRouteEntry[] =
  SITE_ROUTES.filter(isStandaloneRoute);

/** All full-page names, derived from the route inventory. */
export const PAGE_NAMES: readonly PageName[] = FULL_PAGE_ROUTES.map(
  ({ name }) => name,
);

/** Canonical paths of the full pages, keyed by page name. */
const FULL_PAGE_PATHS: ReadonlyMap<PageName, string> = new Map(
  FULL_PAGE_ROUTES.map(({ name, path }) => [name, path]),
);

/**
 * Derive the output file name for a generated route.
 *
 * @param path - Canonical root-relative route path from the inventory.
 * @returns `index.html` for `/`, otherwise the root file name without its slash.
 * @throws When the path is not `/` or a plain root-level `.html` path.
 */
export function routeFileName(path: string): string {
  if (path === "/") return "index.html";
  const match = /^\/([a-z0-9-]+\.html)$/.exec(path);
  if (!match) {
    throw new Error(`routes: unsupported generated route path ${path}`);
  }
  return match[1];
}

/**
 * Look up the canonical path of one full page.
 *
 * @param name - Full-page name from the route inventory.
 * @returns The canonical root-relative path.
 * @throws When the name has no full-page route entry.
 */
export function fullPagePath(name: PageName): string {
  const path = FULL_PAGE_PATHS.get(name);
  if (path === undefined) {
    throw new Error(`routes: unknown full page ${JSON.stringify(name)}`);
  }
  return path;
}

/** Internal SPA page paths in route order (the index uses its HTML file). */
export const INTERNAL_PAGES: readonly string[] = FULL_PAGE_ROUTES.map(
  ({ path }) => `/${routeFileName(path)}`,
);
