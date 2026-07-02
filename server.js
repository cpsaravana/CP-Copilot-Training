const { existsSync, statSync } = require("node:fs");
const { extname, relative, resolve } = require("node:path");

const links = new Map();
const base62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const port = parsePort(process.env.PORT);
const publicRoot = process.env.PUBLIC_DIR ? resolve(process.env.PUBLIC_DIR) : null;
const baseUrl = resolveBaseUrl();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

const server = Bun.serve({
  port,
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    if (request.method === "POST" && url.pathname === "/api/links") {
      return createLink(request);
    }

    if (request.method === "GET" && url.pathname === "/api/links") {
      return jsonResponse(200, Array.from(links.values()));
    }

    if (request.method === "GET") {
      const staticResponse = serveStatic(url.pathname);
      if (staticResponse) {
        return withCors(staticResponse);
      }

      const code = decodeCode(url.pathname);
      if (code) {
        const link = links.get(code);
        if (!link) {
          return jsonResponse(404, { error: "Not found" });
        }

        link.hits += 1;
        return withCors(
          new Response(null, {
            status: 302,
            headers: {
              Location: link.url
            }
          })
        );
      }
    }

    return jsonResponse(404, { error: "Not found" });
  }
});

console.log(`Snip backend listening on ${server.url}`);

async function createLink(request) {
  let payload;

  try {
    payload = await request.json();
  } catch {
    return jsonResponse(400, { error: "Invalid JSON" });
  }

  if (!payload || typeof payload.url !== "string" || !isHttpUrl(payload.url)) {
    return jsonResponse(400, { error: "URL must use http or https" });
  }

  const code = generateUniqueCode();
  const record = {
    code,
    url: payload.url,
    shortUrl: new URL(`/${code}`, baseUrl).toString(),
    hits: 0,
    createdAt: new Date().toISOString()
  };

  links.set(code, record);
  return jsonResponse(201, record);
}

function serveStatic(pathname) {
  if (!publicRoot) {
    return null;
  }

  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (!relativePath) {
    return null;
  }

  const filePath = resolve(publicRoot, relativePath);
  const relativeToRoot = relative(publicRoot, filePath);
  if (relativeToRoot.startsWith("..") || relativeToRoot === "") {
    return null;
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return null;
  }

  return new Response(Bun.file(filePath), {
    status: 200,
    headers: {
      "Content-Type": contentType(filePath)
    }
  });
}

function decodeCode(pathname) {
  if (pathname === "/" || pathname.includes("/", 1)) {
    return null;
  }

  const code = pathname.slice(1);
  return /^[0-9A-Za-z]{6}$/.test(code) ? code : null;
}

function generateUniqueCode() {
  let code = "";

  do {
    code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (value) => base62[value % base62.length]).join("");
  } while (links.has(code));

  return code;
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function resolveBaseUrl() {
  const candidate = process.env.BASE_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${port}`);
  return new URL(candidate).origin;
}

function parsePort(value) {
  const parsed = Number.parseInt(value ?? "3000", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 3000;
}

function jsonResponse(status, payload) {
  return withCors(
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        "Content-Type": "application/json"
      }
    })
  );
}

function withCors(response) {
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(corsHeaders)) {
    headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function contentType(filePath) {
  switch (extname(filePath).toLowerCase()) {
    case ".css":
      return "text/css; charset=utf-8";
    case ".html":
      return "text/html; charset=utf-8";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".png":
      return "image/png";
    case ".svg":
      return "image/svg+xml";
    case ".txt":
      return "text/plain; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}