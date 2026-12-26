/**
 * Page head composable — the runtime replacement for build/head-tags-plugin.ts.
 *
 * Emits the same per-page and site-wide tags the Vite plugin injected into
 * each HTML entry: SEO, Open Graph, Twitter Card, hreflang alternates, PWA
 * icons and splash screens, theme colours, llms.txt discovery links and
 * JSON-LD structured data.  Metadata still comes from the single source
 * `build/site-meta.ts`.
 */
import socialButtons from "../../../configs/link-button-groups/index.json";
import { LANGUAGE_LIST } from "../../../configs/language-list";
import { BASE_URL, SITE_AUTHOR, SITE_NAME } from "../../../configs/site-meta";
import type { LinkButtonGroupData } from "../../types/app";
import appleSplashDevices from "../../../build/apple-splash-devices.json";
import { OG_IMAGE, PAGE_META, TWITTER_CREATOR } from "../../../build/site-meta";
import type { PageMetaEntry, PageName } from "../../../build/types";
import { getPageTitle } from "../../platform/page-title";
import { useI18n } from "./useI18n";

/** Canonical codes of all supported languages. */
const LANGUAGE_CODES = LANGUAGE_LIST.map((lang) => lang.code);

/** Author's own profile URLs (index buttons flagged `sameAs`). */
const SOCIAL_PROFILE_URLS: string[] = (
  socialButtons as unknown as LinkButtonGroupData[]
)
  .flatMap((group) => group.buttons)
  .filter(
    (button) =>
      (button.link.type === "external" || button.link.type === "static") &&
      button.sameAs,
  )
  .map((button) =>
    button.link.href.startsWith("/")
      ? `${BASE_URL}${button.link.href}`
      : button.link.href,
  );

/** Apple PWA startup images, one per screen shape. */
const SPLASH_SCREENS = appleSplashDevices.screens;

/**
 * Present a link relation outside Unhead's closed `rel` union to the checker.
 * The object is returned unchanged, so the emitted tag keeps its actual
 * relation and attributes.
 *
 * @param link - The link attributes to emit verbatim.
 * @returns An equivalent value accepted by the link type.
 */
function externalLink(
  link: Record<string, string>,
): Record<string, string> & { rel: "alternate"; href: string } {
  return link as unknown as Record<string, string> & {
    rel: "alternate";
    href: string;
  };
}

/** Generate JSON-LD Person schema for the homepage. */
function homepageJsonLd(): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Steve Hsu",
    alternateName: ["什五", "Steve Hsu (什五)"],
    url: `${BASE_URL}/`,
    sameAs: SOCIAL_PROFILE_URLS,
    description: "Amateur creator - draws, makes videos, and codes sometimes.",
    email: "stevehsudrawing@outlook.com",
    image: OG_IMAGE,
    knowsLanguage: LANGUAGE_CODES,
    gender: "Male",
  });
}

/** Generate JSON-LD WebSite schema with SearchAction for the homepage. */
function websiteJsonLd(): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${BASE_URL}/`,
    description:
      "A curated collection of links to Steve Hsu (什五)'s artworks, software projects, social media, and more.",
    inLanguage: LANGUAGE_CODES,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${BASE_URL}/?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  });
}

/** Generate JSON-LD BreadcrumbList schema for a sub-page. */
function breadcrumbJsonLd(meta: PageMetaEntry): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
      {
        "@type": "ListItem",
        position: 2,
        name: meta.jsonLDPageName,
        item: `${BASE_URL}${meta.pagePath}`,
      },
    ],
  });
}

/**
 * Install the head tags for one page.
 *
 * @param pageName - The page's name from `configs/pages.ts` (e.g. "about").
 */
export function usePageHead(pageName: PageName): void {
  const meta = PAGE_META[pageName];
  const url = `${BASE_URL}${meta.pagePath}`;
  const { locale, t } = useI18n();

  // Common tags: icons, PWA meta, legacy image_src and the browser gate.
  const commonMeta = [
    { name: "mobile-web-app-capable", content: "yes" },
    { name: "apple-mobile-web-app-capable", content: "yes" },
    {
      name: "apple-mobile-web-app-status-bar-style",
      content: "black-translucent",
    },
    { name: "apple-mobile-web-app-title", content: SITE_NAME },
    { name: "author", content: SITE_AUTHOR },
  ];

  const commonLinks = [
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
    // The legacy image_src link carries its URL in `content`, not `href`.
    externalLink({ rel: "image_src", content: OG_IMAGE }),
  ] as const;

  // Full-tier page tags: manifest, sitemap, theme colours, splash screens.
  const fullLinks = [
    { rel: "manifest", href: "/manifest.json" },
    externalLink({
      rel: "sitemap",
      type: "application/xml",
      title: "Sitemap",
      href: "/sitemap.xml",
    }),
    ...SPLASH_SCREENS.map(({ w, h, pw, ph, r }) => ({
      rel: "apple-touch-startup-image" as const,
      href: `/images/png/splash/apple-splash-${w}-${h}.png`,
      media: `(device-width: ${pw}px) and (device-height: ${ph}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    })),
  ] as const;

  const fullMeta = [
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
  ];

  // llms.txt discovery links (full pages only in the original plugin).
  const llmsLinks = [
    {
      rel: "alternate",
      type: "text/markdown",
      href: `/${pageName}.html.md`,
    },
    externalLink({ rel: "describedby", href: "/llms.txt" }),
  ] as const;

  // SEO tags.
  const seoMeta = [
    { name: "description", content: meta.description },
    { name: "robots", content: meta.robots },
  ];
  const seoLinks = [{ rel: "canonical", href: url }] as const;

  // Open Graph.
  const ogMeta = [
    { property: "og:type", content: "website" },
    { property: "og:url", content: url },
    { property: "og:title", content: meta.title },
    { property: "og:description", content: meta.description },
    { property: "og:image", content: OG_IMAGE },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:locale", content: "en_US" },
    { property: "og:locale:alternate", content: "zh_Hans_CN" },
    { property: "og:locale:alternate", content: "zh_Hant_TW" },
  ];

  // Twitter Card.
  const twitterMeta = [
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: meta.title },
    { name: "twitter:description", content: meta.description },
    { name: "twitter:image", content: OG_IMAGE },
    { name: "twitter:creator", content: TWITTER_CREATOR },
  ];

  // hreflang alternates.
  const hreflangLinks = [
    ...LANGUAGE_LIST.map((lang) => ({
      rel: "alternate" as const,
      hreflang: lang.code,
      href: `${url}?lang=${lang.code}`,
    })),
    { rel: "alternate" as const, hreflang: "x-default", href: url },
  ];

  // JSON-LD structured data.
  const ldScripts =
    meta.jsonLDType === "homepage"
      ? [homepageJsonLd(), websiteJsonLd()]
      : meta.jsonLDType === "breadcrumb"
        ? [breadcrumbJsonLd(meta)]
        : [];

  useHead(() => ({
    title: getPageTitle(t, pageName),
    htmlAttrs: { lang: locale.value },
    meta: [...commonMeta, ...fullMeta, ...seoMeta, ...ogMeta, ...twitterMeta],
    link: [
      ...commonLinks,
      ...fullLinks,
      ...llmsLinks,
      ...seoLinks,
      ...hreflangLinks,
    ],
    script: [
      {
        type: "text/javascript",
        src: "/legacy/env-detection.js",
      },
      ...ldScripts.map((innerHTML) => ({
        type: "application/ld+json" as const,
        innerHTML,
      })),
    ],
    noscript: [
      '<meta http-equiv="refresh" content="0;url=/error-javascript-disabled.html">',
    ],
  }));
}
