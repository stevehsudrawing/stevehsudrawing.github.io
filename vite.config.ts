import vue from "@vitejs/plugin-vue";
import { BootstrapVueNextResolver } from "bootstrap-vue-next/resolvers";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Components from "unplugin-vue-components/vite";
import { defineConfig } from "vite";
import { contentInjectionPlugin } from "./build/content-injection-plugin.ts";
import { domainInjectionPlugin } from "./build/domain-injection-plugin.ts";
import { headTagsPlugin } from "./build/head-tags-plugin.ts";
import { iconSubsetPlugin } from "./build/icon-subset-plugin.ts";
import { legacyCssPlugin } from "./build/legacy-css-plugin.ts";
import { llmsTxtPlugin } from "./build/llms-txt-plugin.ts";
import { minifyPlugin } from "./build/minify-plugin.ts";
import { sitemapPlugin } from "./build/sitemap-plugin.ts";
import { swScopePlugin } from "./build/sw-scope-plugin.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "/",
  root: resolve(__dirname, "src"),

  plugins: [
    vue(),
    Components({
      resolvers: [BootstrapVueNextResolver()],
      dts: true,
      directives: true,
    }),
    contentInjectionPlugin(),
    domainInjectionPlugin(),
    headTagsPlugin(),
    iconSubsetPlugin(),
    minifyPlugin(),
    sitemapPlugin(),
    llmsTxtPlugin(),
    legacyCssPlugin(),
    swScopePlugin(),
  ],

  server: {
    port: 5173,
    open: false,
  },

  publicDir: resolve(__dirname, "public"),

  css: {
    preprocessorOptions: {
      // Bootstrap is compiled from source, so a bare specifier has to resolve
      // against the project's own node_modules rather than the Vite root.
      scss: {
        loadPaths: [resolve(__dirname, "node_modules")],
        silenceDeprecations: [
          "import",
          "global-builtin",
          "color-functions",
          "if-function",
        ],
      },
    },
  },

  build: {
    target: "es2015",
    outDir: resolve(__dirname, "dist"),
    rollupOptions: {
      input: {
        main: resolve(__dirname, "src", "index.html"),
        about: resolve(__dirname, "src", "about.html"),
        "artworks-and-videos": resolve(
          __dirname,
          "src",
          "artworks-and-videos.html",
        ),
        gallery: resolve(__dirname, "src", "gallery.html"),
        "blogs-and-sponsor": resolve(
          __dirname,
          "src",
          "blogs-and-sponsor.html",
        ),
        chatting: resolve(__dirname, "src", "chatting.html"),
        softwares: resolve(__dirname, "src", "softwares.html"),
      },
    },
  },
});
