// Development only. Start with node --import tsx scripts/yarnbound-rooms.ts.
// A private LAN address is opt-in for two-device testing on a trusted network.
import { appendFileSync, mkdirSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { isIPv4 } from "node:net";
import { extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { attachRooms } from "../src/arcade/stitch/rooms/server";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const logDir = fileURLToPath(new URL("../build/", import.meta.url));
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".woff2": "font/woff2", ".txt": "text/plain", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon",
};

export function previewHost(value = "127.0.0.1") {
  if (value === "localhost") return "127.0.0.1";
  if (value === "127.0.0.1" || value === "::1") return value;
  if (isIPv4(value) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(value)) return value;
  throw new Error("Use loopback or an explicit private LAN address for HOST.");
}

function allowedHost(req: IncomingMessage) {
  const address = req.socket.localAddress;
  const port = req.socket.localPort;
  const host = req.headers.host;
  const local = address === "127.0.0.1" || address === "::1";
  return host === `${address === "::1" ? "[::1]" : address}:${port}` || (local && host === "localhost:" + port);
}

export async function createPreview(append: (event: unknown) => void) {
  const root = await realpath(dist);
  const server = createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    if (!allowedHost(req)) return res.writeHead(403).end();
    if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405, { Allow: "GET, HEAD" }).end();
    const path = req.url?.split("?")[0] ?? "";
    const name = path === "/" ? "index.html" : path.slice(1);
    const type = types[extname(name)];
    // Only plain build asset paths. Reject encoded names and dot segments,
    // and resolve symlinks before reading so the match log stays private.
    if (!type || !path.startsWith("/") ||
        !name.split("/").every(part => /^[\w-][\w.-]*$/.test(part))) return res.writeHead(404).end();
    try {
      const file = await realpath(join(root, name));
      if (!file.startsWith(root + sep)) return res.writeHead(404).end();
      const data = await readFile(file);
      const body = name === "index.html" ? data.toString("utf8").replace("</head>",
        '<meta name="yarnbound-rooms" content="enabled"></head>') : data;
      res.writeHead(200, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.on("upgrade", (req, socket) => {
    if (!allowedHost(req) || req.url !== "/yarnbound-ws") socket.destroy();
  });
  const detach = attachRooms(server, append);
  function stop() {
    detach();
    server.close();
  }
  return { server, stop };
}

async function main() {
  const host = previewHost(process.env.HOST);
  const port = Number(process.env.PORT ?? 4318);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  mkdirSync(logDir, { recursive: true, mode: 0o700 });
  const log = join(logDir, "yarnbound-matches.jsonl");
  const { server, stop } = await createPreview(event => {
    appendFileSync(log, JSON.stringify(event) + "\n", { mode: 0o600 });
  });
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  server.listen(port, host, () => {
    console.log(`Local Yarnbound preview at http://${host === "::1" ? "[::1]" : host}:${port}/`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) void main();
