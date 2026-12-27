/**
 * Head metadata for the standalone document pages.
 *
 * The layout owns the document language and the inline legacy style; this
 * composable emits only the per-document title, canonical URL and social,
 * search and icon metadata.
 */
import {
  BASE_URL,
  OG_IMAGE,
  SITE_NAME,
  TWITTER_CREATOR,
} from "../../../configs/site-meta";

/** Shared favicon and browser icon declarations for standalone documents. */
const STANDALONE_ICONS = [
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

/** Visible title and description owned by one standalone document page. */
export interface StandaloneHeadInput {
  /** Visible page title without the site-name suffix. */
  title: string;
  /** Meta description for search and social previews. */
  description: string;
}

/**
 * Build the complete document title for one standalone page.
 *
 * @param title - Visible page title without the site-name suffix.
 * @returns The title with the site-name suffix.
 */
function standaloneDocumentTitle(title: string): string {
  return `${title} - ${SITE_NAME}`;
}

/**
 * Declare one standalone document's complete metadata through `useHead`.
 *
 * @param input - The page's visible title and metadata description.
 * @returns Nothing; the tags are registered for the current document.
 */
export function useStandaloneHead({
  title,
  description,
}: StandaloneHeadInput): void {
  const route = useRoute();
  const fullTitle = standaloneDocumentTitle(title);
  const documentUrl = `${BASE_URL}${route.path}`;

  useHead({
    title: fullTitle,
    meta: [
      { name: "description", content: description },
      { name: "author", content: "Steve Hsu" },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: documentUrl },
      { property: "og:title", content: fullTitle },
      { property: "og:description", content: description },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "en_US" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: fullTitle },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "twitter:creator", content: TWITTER_CREATOR },
      { name: "theme-color", content: "#ffffff" },
    ],
    link: [{ rel: "canonical", href: documentUrl }, ...STANDALONE_ICONS],
  });
}

/**
 * Declare the minimal discovery metadata for a standalone redirect document.
 *
 * Redirect pages carry no canonical, social-card or structured-data metadata;
 * the page itself registers its refresh and, where needed, its language router.
 *
 * @param input - The page's visible title and metadata description.
 * @returns Nothing; the tags are registered for the current document.
 */
export function useStandaloneRedirectHead({
  title,
  description,
}: StandaloneHeadInput): void {
  useHead({
    title: standaloneDocumentTitle(title),
    meta: [
      { name: "description", content: description },
      { name: "author", content: "Steve Hsu" },
      { name: "robots", content: "noindex, follow" },
      { name: "theme-color", content: "#ffffff" },
    ],
    link: [...STANDALONE_ICONS],
  });
}
