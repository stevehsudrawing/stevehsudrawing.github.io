/**
 * Nuxt configuration for the Link-Hub static site.
 *
 * Prerendering is the only runtime: the seven page documents are generated
 * from their real Vue components, while browser-only overlays mount after
 * hydration.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Components from "unplugin-vue-components/vite";
import { BootstrapVueNextResolver } from "bootstrap-vue-next";
import { STANDALONE_DOCUMENTS } from "./configs/standalone-documents";
import { iconSubsetPlugin } from "./scripts/vite-plugins/icon-subset";
import { legacyCssInlinePlugin } from "./scripts/vite-plugins/legacy-css-inline";
import { originDocumentsDevPlugin } from "./scripts/vite-plugins/origin-documents-dev";

const ROOT = dirname(fileURLToPath(import.meta.url));
const APP = resolve(ROOT, "app");

/** Every public page URL and the real component that renders it. */
const PAGE_ROUTES = [
  {
    name: "index",
    path: "/",
    aliases: ["/index.html"],
    component: "IndexPage.vue",
  },
  {
    name: "about",
    path: "/about.html",
    aliases: [],
    component: "AboutPage.vue",
  },
  {
    name: "artworks-and-videos",
    path: "/artworks-and-videos.html",
    aliases: [],
    component: "ArtworksPage.vue",
  },
  {
    name: "gallery",
    path: "/gallery.html",
    aliases: [],
    component: "GalleryPage.vue",
  },
  {
    name: "blogs-and-sponsor",
    path: "/blogs-and-sponsor.html",
    aliases: [],
    component: "BlogsPage.vue",
  },
  {
    name: "chatting",
    path: "/chatting.html",
    aliases: [],
    component: "ChattingPage.vue",
  },
  {
    name: "softwares",
    path: "/softwares.html",
    aliases: [],
    component: "SoftwaresPage.vue",
  },
] as const;

/** Vue components for the manifest's standalone documents. */
const STANDALONE_COMPONENTS = {
  "403.html": "ForbiddenPage.vue",
  "404.html": "NotFoundPage.vue",
  "error-javascript-disabled.html": "JavaScriptDisabledPage.vue",
  "error-offline.html": "OfflinePage.vue",
  "error-unsupported-browser.html": "UnsupportedBrowserPage.vue",
  "copyright-notice.html": "CopyrightNoticePage.vue",
  "worldview.html": "WorldviewPage.vue",
} as const satisfies Record<
  (typeof STANDALONE_DOCUMENTS)[number]["fileName"],
  string
>;

/** Stable route names for the manifest's standalone documents. */
const STANDALONE_ROUTE_NAMES = {
  "403.html": "standalone-403",
  "404.html": "standalone-404",
  "error-javascript-disabled.html": "standalone-javascript-disabled",
  "error-offline.html": "standalone-offline",
  "error-unsupported-browser.html": "standalone-unsupported-browser",
  "copyright-notice.html": "standalone-copyright-notice",
  "worldview.html": "standalone-worldview",
} as const satisfies Record<
  (typeof STANDALONE_DOCUMENTS)[number]["fileName"],
  string
>;

/** Standalone routes derived from the single document manifest. */
const STANDALONE_ROUTES = STANDALONE_DOCUMENTS.map((document) => ({
  name: STANDALONE_ROUTE_NAMES[document.fileName],
  path: document.route,
  component: STANDALONE_COMPONENTS[document.fileName],
}));

/** The full pages and standalone documents `nuxt generate` must prerender. */
const PRERENDER_ROUTES = [
  ...PAGE_ROUTES.map((page) => page.path),
  ...STANDALONE_DOCUMENTS.map((document) => document.route),
];

/** Standalone documents load no application scripts. */
const ROUTE_RULES = Object.fromEntries(
  STANDALONE_DOCUMENTS.map((document) => [document.route, { noScripts: true }]),
);

export default defineNuxtConfig({
  compatibilityDate: "2026-12-25",
  devtools: { enabled: false },
  telemetry: false,
  ssr: true,

  app: {
    rootId: "app",
    baseURL: "/",
    head: {
      charset: "utf-8",
      viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
    },
  },

  routeRules: ROUTE_RULES,

  // Nuxt inlines every Vue module's styles during SSR by default. The default
  // layout's global sheets are already emitted as its linked stylesheet, so
  // inlining them there would ship the complete CSS a second time. Component
  // styles stay inline; layout styles stay in their linked sheet.
  features: {
    inlineStyles: (id) => {
      if (!id) return false;
      return (
        id.includes(".vue") &&
        !id.replace(/\\/g, "/").split("?")[0].includes("/app/layouts/")
      );
    },
  },

  hooks: {
    "pages:extend"(pages) {
      pages.splice(0, pages.length);
      for (const page of PAGE_ROUTES) {
        pages.push({
          name: page.name,
          path: page.path,
          alias: [...page.aliases],
          file: resolve(APP, "pages", page.component),
          meta: { pageName: page.name },
        });
      }
      for (const page of STANDALONE_ROUTES) {
        pages.push({
          name: page.name,
          path: page.path,
          alias: [],
          file: resolve(APP, "standalone", "pages", page.component),
        });
      }
    },
  },

  // The package's UMD main entry cannot be imported externally during SSR;
  // bundling through Vite selects its ESM build instead.
  build: {
    transpile: ["@panzoom/panzoom"],
  },

  // A sibling payload directory would collide with the flat *.html documents.
  experimental: {
    payloadExtraction: false,
    // Render /404.html through the custom error page during prerendering,
    // instead of writing Nuxt's empty SPA fallback for this reserved path.
    prerenderErrorPages: [404],
    // Scriptless routes would otherwise gain declarative speculation-rule
    // scripts, and every full page would mention them as navigation targets.
    speculationRules: false,
  },

  nitro: {
    prerender: {
      crawlLinks: false,
      failOnError: true,
      routes: PRERENDER_ROUTES,
    },
  },

  vite: {
    build: {
      target: "es2015",
    },
    css: {
      preprocessorOptions: {
        scss: {
          loadPaths: [resolve(ROOT, "node_modules")],
          quietDeps: true,
          silenceDeprecations: [
            "import",
            "global-builtin",
            "color-functions",
            "if-function",
          ],
        },
      },
    },
    plugins: [
      // Resolve BootstrapVueNext's kebab-case template tags without
      // auto-importing any application component.
      Components({
        dirs: [],
        dts: false,
        resolvers: [BootstrapVueNextResolver()],
      }),
      iconSubsetPlugin(),
      originDocumentsDevPlugin(),
      legacyCssInlinePlugin(ROOT),
    ],
  },
});
