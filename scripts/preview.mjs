/**
 * Plain Node static preview for `.output/public`.
 *
 * Serves real files with directory indexes and HEAD support, never rewrites
 * an unknown route to a status-200 app shell, and answers it with the
 * generated `404.html` body and status 404. Intended for local verification.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATIC_ROOT = resolve(ROOT, ".output", "public");
const HOST = "127.0.0.1";
const PORT = Number.parseInt(process.env.PORT ?? "4173", 10);

/** MIME types for the files the static site emits and serves. */
const CONTENT_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".htm", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".map", "application/json; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".avif", "image/avif"],
  [".gif", "image/gif"],
  [".ico", "image/x-icon"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".ttf", "font/ttf"],
  [".wasm", "application/wasm"],
  [".mp4", "video/mp4"],
  [".webm", "video/webm"],
]);

/** No-cache headers for every verification response. */
const NO_CACHE = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

/**
 * Determine whether a candidate path stays inside the generated root.
 *
 * @param {string} candidate - Absolute path after URL decoding.
 * @returns {boolean} True when it is the root or one of its descendants.
 */
function isInsideRoot(candidate) {
  return candidate === STATIC_ROOT || candidate.startsWith(STATIC_ROOT + sep);
}

/**
 * Resolve a request pathname to a file or directory inside the output root.
 * Returns null for malformed, traversing or otherwise unsafe paths.
 *
 * @param {string} pathname - Encoded URL pathname.
 * @returns {string | null} Absolute candidate path, or null.
 */
function resolveRequestPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const candidate = resolve(STATIC_ROOT, `.${decoded}`);
  if (!isInsideRoot(candidate)) return null;
  // Dot segments are normalised above; a surviving segment named `..` could
  // only arise from an encoded separator confusion and is never a real file.
  if (decoded.split(/[\\/]/).some((part) => part === "..")) return null;
  return candidate;
}

/**
 * Send a response with the common no-cache headers.
 *
 * @param {import("node:http").ServerResponse} res - Response.
 * @param {number} status - HTTP status.
 * @param {string} contentType - Content-Type header.
 * @param {Buffer | string} [body] - Response body; omitted for HEAD.
 * @param {boolean} head - Whether to suppress the body.
 */
function send(res, status, contentType, body, head) {
  const buffer = body === undefined ? Buffer.alloc(0) : Buffer.from(body);
  res.writeHead(status, {
    ...NO_CACHE,
    "Content-Type": contentType,
    "Content-Length": buffer.byteLength,
  });
  res.end(head ? undefined : buffer);
}

/**
 * Serve the generated 404 document with status 404.
 *
 * @param {import("node:http").ServerResponse} res - Response.
 * @param {boolean} head - Whether this is a HEAD request.
 * @returns {Promise<void>} Resolves after responding.
 */
async function sendNotFound(res, head) {
  let body;
  try {
    body = await readFile(resolve(STATIC_ROOT, "404.html"));
  } catch {
    send(res, 404, "text/plain; charset=utf-8", "404 Not Found\n", head);
    return;
  }
  send(res, 404, "text/html; charset=utf-8", body, head);
}

/**
 * Handle one static-file request.
 *
 * @param {import("node:http").IncomingMessage} req - Request.
 * @param {import("node:http").ServerResponse} res - Response.
 * @returns {Promise<void>} Resolves after responding.
 */
async function handle(req, res) {
  const head = req.method === "HEAD";
  if (req.method !== "GET" && !head) {
    res.writeHead(405, {
      ...NO_CACHE,
      Allow: "GET, HEAD",
      "Content-Type": "text/plain; charset=utf-8",
    });
    res.end("Method Not Allowed\n");
    return;
  }

  // Parse origin-form request targets directly. `new URL("//x", base)` would
  // read `//x` as a host name and silently turn it into the root path.
  const requestTarget = req.url ?? "/";
  if (!requestTarget.startsWith("/")) {
    await sendNotFound(res, head);
    return;
  }
  const candidate = resolveRequestPath(requestTarget.split(/[?#]/, 1)[0]);
  if (!candidate) {
    await sendNotFound(res, head);
    return;
  }

  let target = candidate;
  try {
    const info = await stat(target);
    if (info.isDirectory()) {
      target = resolve(target, "index.html");
      const indexInfo = await stat(target);
      if (!indexInfo.isFile()) throw new Error("not a file");
    } else if (!info.isFile()) {
      throw new Error("not a file");
    }
  } catch {
    await sendNotFound(res, head);
    return;
  }

  if (!isInsideRoot(target)) {
    await sendNotFound(res, head);
    return;
  }
  let body;
  try {
    body = await readFile(target);
  } catch {
    await sendNotFound(res, head);
    return;
  }
  const type = CONTENT_TYPES.get(extname(target).toLowerCase());
  send(res, 200, type ?? "application/octet-stream", body, head);
}

/**
 * Start the preview server.
 *
 * @returns {Promise<void>} Resolves once listening; rejects on startup failure.
 */
async function main() {
  const info = await stat(STATIC_ROOT).catch(() => null);
  if (!info?.isDirectory()) {
    throw new Error(
      `preview: ${STATIC_ROOT} does not exist; run pnpm build first`,
    );
  }
  const server = createServer((req, res) => {
    void handle(req, res).catch((error) => {
      console.error("preview request failed:", error);
      if (!res.headersSent) {
        send(
          res,
          500,
          "text/plain; charset=utf-8",
          "500 Internal Error\n",
          false,
        );
      } else {
        res.end();
      }
    });
  });
  server.on("error", (error) => {
    console.error(`preview: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(PORT, HOST, () => {
    console.log(`Static preview: http://${HOST}:${PORT}/ (${STATIC_ROOT})`);
  });
}

await main();
