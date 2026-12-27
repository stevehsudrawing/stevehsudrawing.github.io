/**
 * Standalone document inventory — the machine facts shared by Nuxt routing,
 * the static output audit and workspace tooling. Page copy and head values
 * stay in the Vue pages.
 */

/** Role of one standalone document in the site's output contract. */
export type StandaloneDocumentKind = "error" | "redirect";

/** One standalone document's file name, route and role. */
export interface StandaloneDocument {
  /** Output file name at the public site root. */
  readonly fileName: string;
  /** Root-relative route served for the document. */
  readonly route: string;
  /** Whether the document is an error page or a redirect notice. */
  readonly kind: StandaloneDocumentKind;
}

/** Every standalone document emitted as a real Nuxt page. */
export const STANDALONE_DOCUMENTS = [
  { fileName: "403.html", route: "/403.html", kind: "error" },
  { fileName: "404.html", route: "/404.html", kind: "error" },
  {
    fileName: "error-javascript-disabled.html",
    route: "/error-javascript-disabled.html",
    kind: "error",
  },
  {
    fileName: "error-offline.html",
    route: "/error-offline.html",
    kind: "error",
  },
  {
    fileName: "error-unsupported-browser.html",
    route: "/error-unsupported-browser.html",
    kind: "error",
  },
  {
    fileName: "copyright-notice.html",
    route: "/copyright-notice.html",
    kind: "redirect",
  },
  {
    fileName: "worldview.html",
    route: "/worldview.html",
    kind: "redirect",
  },
] as const satisfies readonly StandaloneDocument[];
