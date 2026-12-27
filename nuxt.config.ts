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
import {
  SITE_ROUTES,
  STANDALONE_ROUTES,
  routeFileName,
} from "./configs/routes";
import { iconSubsetPlugin } from "./scripts/vite-plugins/icon-subset";
import { legacyCssInlinePlugin } from "./scripts/vite-plugins/legacy-css-inline";
import { originDocumentsDevPlugin } from "./scripts/vite-plugins/origin-documents-dev";

const ROOT = dirname(fileURLToPath(import.meta.url));
const APP = resolve(ROOT, "app");

/**
 * Derive the stable Nuxt route name of one standalone document.
 *
 * @param path - Canonical root-relative standalone path.
 * @returns The `standalone-*` route name used by the router.
 */
function standaloneRouteName(path: string): string {
  const stem = routeFileName(path).replace(/\.html$/, "");
  return `standalone-${stem.replace(/^error-/, "")}`;
}

/** The full pages and standalone documents `nuxt generate` must prerender. */
const PRERENDER_ROUTES = SITE_ROUTES.map(({ path }) => path);

/** Standalone documents load no application scripts. */
const ROUTE_RULES = Object.fromEntries(
  STANDALONE_ROUTES.map(({ path }) => [path, { noScripts: true }]),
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
      for (const route of SITE_ROUTES) {
        if (route.kind === "page") {
          pages.push({
            name: route.name,
            path: route.path,
            alias: [...route.aliases],
            file: resolve(APP, "pages", route.component),
            meta: { pageName: route.name },
          });
        } else {
          pages.push({
            name: standaloneRouteName(route.path),
            path: route.path,
            alias: [],
            file: resolve(APP, "standalone", "pages", route.component),
            meta: { layout: "standalone" },
          });
        }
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
