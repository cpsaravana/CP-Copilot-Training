const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = process.env.PUBLIC_DIR;

function resolveBaseUrl() {
  if (process.env.BASE_URL) {
    try {
      return new URL(process.env.BASE_URL).origin;
    } catch {
      return process.env.BASE_URL.replace(/\/$/, "");
    }
  }

  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`.replace(/\/$/, "");
  }

  return `http://localhost:${PORT}`;
}

const BASE_URL = resolveBaseUrl();
const links = new Map();
const BASE62 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

function randomCode(length = 6) {
  let value = "";
  for (let i = 0; i < length; i += 1) {
    const index = Math.floor(Math.random() * BASE62.length);
    value += BASE62[index];
  }
  return value;
}

function createUniqueCode() {
  let code = randomCode(6);
  while (links.has(code)) {
    code = randomCode(6);
  }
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

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";

    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error("Payload too large"));
      }
    });

    req.on("end", () => {
      try {
        const parsed = JSON.parse(data || "{}");
        resolve(parsed);
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });

    req.on("error", reject);
  });
}

function resolveStaticPath(urlPath) {
  if (!PUBLIC_DIR) {
    return null;
  }

  const relativePath = urlPath === "/" ? "/index.html" : urlPath;
  const publicRoot = path.resolve(PUBLIC_DIR);
  const filePath = path.resolve(path.join(publicRoot, relativePath.replace(/^\/+/, "")));

  if (!filePath.startsWith(publicRoot)) {
    return null;
  }

  return filePath;
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "application/javascript; charset=utf-8";
  if (ext === ".json") return "application/json; charset=utf-8";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}

function tryServeStatic(req, res, pathname) {
  if (req.method !== "GET") {
    return false;
  }

  const candidate = resolveStaticPath(pathname);
  if (!candidate || !fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return false;
  }

  setCorsHeaders(res);
  res.writeHead(200, { "Content-Type": contentTypeFor(candidate) });
  fs.createReadStream(candidate).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = parsedUrl.pathname;

  if (req.method === "OPTIONS") {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (pathname === "/api/links" && req.method === "POST") {
    try {
      const body = await readBody(req);

      if (!body || typeof body.url !== "string" || !isHttpUrl(body.url)) {
        sendJson(res, 400, { error: "url must be a valid http(s) URL" });
        return;
      }

      const code = createUniqueCode();
      const createdAt = new Date().toISOString();
      const link = {
        code,
        url: body.url,
        shortUrl: `${BASE_URL}/${code}`,
        hits: 0,
        createdAt,
      };

      links.set(code, link);
      sendJson(res, 201, link);
      return;
    } catch {
      sendJson(res, 400, { error: "invalid JSON body" });
      return;
    }
  }

  if (pathname === "/api/links" && req.method === "GET") {
    sendJson(res, 200, Array.from(links.values()));
    return;
  }

  if (tryServeStatic(req, res, pathname)) {
    return;
  }

  if (req.method === "GET") {
    const code = pathname.replace(/^\//, "");
    const link = links.get(code);

    if (!link) {
      sendJson(res, 404, { error: "not found" });
      return;
    }

    link.hits += 1;
    setCorsHeaders(res);
    res.writeHead(302, { Location: link.url });
    res.end();
    return;
  }

  sendJson(res, 404, { error: "not found" });
});

server.listen(PORT, () => {
  console.log(`Snip backend listening on ${PORT}`);
  console.log(`Base URL: ${BASE_URL}`);
});