/**
 * Vite development middleware for the origin-carrying public documents.
 *
 * `robots.txt` lives under `public/` with the canonical origin placeholder.
 * During development this plugin answers that exact path from the live source
 * through the shared placeholder rules; the static output stage writes the
 * generated copy.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { VitePlugin } from "nuxt/schema";
import {
  ORIGIN_TARGETS,
  readPublicSource,
  resolveOrigin,
} from "../lib/origin-documents.ts";

/** Repository root containing the live `public/` sources. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Vite plugin that answers the origin-carrying `robots.txt` path from the live
 * `public/` source during development.
 *
 * @returns A Vite plugin with only a development-server middleware.
 */
export function originDocumentsDevPlugin(): VitePlugin {
  return {
    name: "origin-documents-dev-plugin",
    configureServer(server): void {
      server.middlewares.use((req, res, next): void => {
        const pathname = (req.url ?? "").split("?")[0];
        const target = ORIGIN_TARGETS.find((file) => pathname === `/${file}`);
        const method = req.method ?? "";
        if (!target || (method !== "GET" && method !== "HEAD")) {
          next();
          return;
        }

        void (async (): Promise<void> => {
          try {
            const source = await readPublicSource(ROOT, target);
            const body = resolveOrigin(source, `public/${target}`);
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            res.setHeader("Content-Length", String(Buffer.byteLength(body)));
            res.end(method === "HEAD" ? undefined : body);
          } catch (error) {
            next(error as Error);
          }
        })();
      });
    },
  };
}
