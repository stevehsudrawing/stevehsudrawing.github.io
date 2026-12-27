/**
 * Shared site metadata — site identity, social metadata, the page metadata
 * table and its types. Imported by the app, static stages and workspace tools;
 * this module must not import browser-only code.
 */

import type { PageName } from "./routes.ts";

/** Canonical base URL of the deployed site (for copy-link generation). */
export const BASE_URL = "https://stevehsu.link";

/** Site name used in <title> fallbacks and share text. */
export const SITE_NAME = "Steve Hsu (什五)'s Link-Hub";

/** Site author. */
export const SITE_AUTHOR = "Steve Hsu (什五)";

/** Site owner's GitHub username. */
export const GITHUB_USERNAME = "stevehsudrawing";

/** Site GitHub repository (owner/repo). */
export const GITHUB_REPO = "stevehsudrawing/stevehsudrawing.github.io";

/** GitHub-rendered notice for the restricted artwork in `public/images/`. */
export const ARTWORK_COPYRIGHT_NOTICE_URL = `https://github.com/${GITHUB_REPO}/blob/main/public/images/README.md`;

/** Absolute URL of the Open Graph / Twitter Card share image (1200x630). */
export const OG_IMAGE = `${BASE_URL}/images/png/banner.png`;

/** Natural pixel width of the Open Graph / Twitter Card share image. */
export const OG_IMAGE_WIDTH = 1200;

/** Natural pixel height of the Open Graph / Twitter Card share image. */
export const OG_IMAGE_HEIGHT = 630;

/** Twitter/X handle for `twitter:creator` meta tag. */
export const TWITTER_CREATOR = "@stevehsudrawing";

/**
 * Shared browser-icon link attributes for full and standalone documents, in
 * head order. Full pages append their legacy `image_src` link after these.
 */
export const SITE_ICON_LINKS = [
  {
    rel: "icon",
    href: "/images/svg/favicons/small.svg",
    type: "image/svg+xml",
  },
  {
    rel: "icon",
    href: "/images/png/favicons/general.png",
    type: "image/png",
    sizes: "96x96",
  },
  { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
  {
    rel: "apple-touch-icon",
    sizes: "180x180",
    href: "/images/png/favicons/apple-touch-icon.png",
  },
  {
    rel: "mask-icon",
    href: "/images/svg/favicons/safari-pinned-tab.svg",
    color: "#222",
  },
] as const;

/**
 * Shared adaptive browser-chrome colors, in head order. Standalone documents
 * only follow the OS color scheme; full pages keep the same theme-color pair.
 */
export const SITE_THEME_COLOR_META = [
  {
    name: "theme-color",
    content: "#222",
    media: "(prefers-color-scheme: dark)",
  },
  {
    name: "theme-color",
    content: "#ffffff",
    media: "(prefers-color-scheme: light)",
  },
] as const;

/** Page tier classification that controls which entry script and head tags are used. */
export type PageTier = "full" | "none";

/** JSON-LD structured data format type for a page. */
export type JsonLDType = "homepage" | "breadcrumb" | "none";

/** Sitemap change frequency values per the sitemaps.org protocol. */
export type Changefreq =
  "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

/** Metadata for one page, used by head generation and static discovery files. */
export interface PageMetaEntry {
  /** Page title (already includes site name suffix). */
  title: string;
  /** Meta description for SEO and social sharing. */
  description: string;
  /** Robots meta value (e.g. "index, follow", "noindex"). */
  robots: string;
  /** Type of JSON-LD structured data to generate for this page. */
  jsonLDType: JsonLDType;
  /** Human-readable page name for breadcrumb JSON-LD (required when jsonLDType is 'breadcrumb'). */
  jsonLDPageName?: string;
  /** Page tier that controls which features and scripts are loaded. */
  tier: PageTier;
  /** Change frequency for sitemap.xml. Only needed for indexable pages. */
  changefreq?: Changefreq;
  /** Priority for sitemap.xml (0.0 to 1.0). Only needed for indexable pages. */
  priority?: number;
}

/** Map of page names to their metadata entries. */
export type PageMetaMap = Record<PageName, PageMetaEntry>;

/** Per-page metadata map that drives head generation and page tier selection. */
export const PAGE_META: PageMetaMap = {
  index: {
    title: SITE_NAME,
    description:
      "A curated collection of links to Steve Hsu (什五)'s artworks, software projects, social media, and more. Find all of Steve Hsu (什五)'s online presence in one place.",
    robots: "index, follow",
    jsonLDType: "homepage",
    tier: "full",
    changefreq: "weekly",
    priority: 1.0,
  },
  about: {
    title: `About - ${SITE_NAME}`,
    description:
      "Learn more about Steve Hsu (什五) - an artist, developer, and creator. Find contact information, emails, and ways to get in touch.",
    robots: "index, follow",
    jsonLDType: "breadcrumb",
    jsonLDPageName: "About",
    tier: "full",
    changefreq: "monthly",
    priority: 0.8,
  },
  "artworks-and-videos": {
    title: `Artworks & Videos - ${SITE_NAME}`,
    description:
      "Explore Steve Hsu (什五)'s artworks and video creations. Links to Pixiv, art portfolios, video channels, and creative projects.",
    robots: "index, follow",
    jsonLDType: "breadcrumb",
    jsonLDPageName: "Artworks & Videos",
    tier: "full",
    changefreq: "monthly",
    priority: 0.8,
  },
  gallery: {
    title: `Gallery - ${SITE_NAME}`,
    description:
      "Explore the poster gallery of Steve Hsu (什五)'s artwork series, including the page covers and Sticker Collections.",
    robots: "index, follow",
    jsonLDType: "breadcrumb",
    jsonLDPageName: "Gallery",
    tier: "full",
    changefreq: "monthly",
    priority: 0.8,
  },
  "blogs-and-sponsor": {
    title: `Blogs & Sponsor - ${SITE_NAME}`,
    description:
      "Read Steve Hsu (什五)'s blog posts and discover ways to support his work through sponsorship and donations.",
    robots: "index, follow",
    jsonLDType: "breadcrumb",
    jsonLDPageName: "Blogs & Sponsor",
    tier: "full",
    changefreq: "monthly",
    priority: 0.7,
  },
  chatting: {
    title: `Chatting - ${SITE_NAME}`,
    description:
      "Join Steve Hsu (什五)'s community on QQ, Discord, and other social platforms. Connect and chat with like-minded people.",
    robots: "index, follow",
    jsonLDType: "breadcrumb",
    jsonLDPageName: "Chatting",
    tier: "full",
    changefreq: "monthly",
    priority: 0.7,
  },
  softwares: {
    title: `Softwares - ${SITE_NAME}`,
    description:
      "Discover software projects by Steve Hsu (什五), including the Quanto Series and other development tools and utilities.",
    robots: "index, follow",
    jsonLDType: "breadcrumb",
    jsonLDPageName: "Softwares",
    tier: "full",
    changefreq: "monthly",
    priority: 0.7,
  },
};
