# Snip Backend

Tiny URL shortener backend built as a single-file Bun server with zero npm dependencies.

## Run

```bash
bun start
```

## Environment

- `PORT` (default: `3000`)
- `BASE_URL` (origin used in generated `shortUrl` values)
- fallback base URL:
  - `https://$RAILWAY_PUBLIC_DOMAIN` when set
  - otherwise `http://localhost:$PORT`
- `PUBLIC_DIR` (optional): when set, serves static files from this folder

## API

- `POST /api/links` with `{ "url": "https://..." }`
  - `201` returns `{ code, url, shortUrl, hits, createdAt }`
  - `400` for invalid JSON or non-http(s) URL
- `GET /api/links`
  - `200` returns all links in the same shape
- `GET /:code`
  - `302` redirects to original URL and increments `hits`
  - `404` when the code is unknown

All responses include open CORS headers and support `OPTIONS` preflight.