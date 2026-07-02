# Snip Backend

Tiny Bun backend for a URL shortener.

## Run

```sh
bun start
```

## Environment

- `PORT`: server port, defaults to `3000`
- `BASE_URL`: origin used for `shortUrl` values
- `RAILWAY_PUBLIC_DOMAIN`: used as `https://<domain>` when `BASE_URL` is unset
- `PUBLIC_DIR`: optional folder to serve static files from

## API

- `POST /api/links` with `{ "url": "https://example.com" }`
- `GET /api/links`
- `GET /:code`