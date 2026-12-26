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
import { BootstrapVueNextResolver } from "unplugin-vue-components/resolvers";
import { iconSubsetPlugin } from "./scripts/vite-plugins/icon-subset";
import { legacyCssPlugin } from "./scripts/vite-plugins/legacy-css-dev";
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

/** The seven documents `nuxt generate` must prerender. */
const PRERENDER_ROUTES = PAGE_ROUTES.map((page) => page.path);

export default defineNuxtConfig({
  compatibilityDate: "2026-12-25",
  devtools: { enabled: false },
  telemetry: false,
  ssr: true,

  app: {
    rootId: "app",
    baseURL: "/",
    head: {
      htmlAttrs: { lang: "en" },
      charset: "utf-8",
      viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
      title: "Steve Hsu (什五)'s Link-Hub",
      // Without JavaScript the prerendered loading overlay would never be
      // removed; only the global no-script rule hides it.
      noscript: [
        {
          innerHTML: "<style>#loading-screen{display:none !important}</style>",
        },
      ],
    },
  },

  css: [
    "~/styles/bootstrap.scss",
    "@fontsource-variable/inter/opsz-italic.css",
    "@fontsource-variable/inter/opsz.css",
    "@fontsource-variable/roboto-mono/wght.css",
    "~/styles/theme.scss",
    "~/styles/parameters.scss",
    "~/styles/fonts.scss",
    "~/styles/base.scss",
  ],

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
      legacyCssPlugin(),
      originDocumentsDevPlugin(),
    ],
  },
});
