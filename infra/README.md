# infra

Production container for the frontend: a multi-stage build (Node 24 → `npm ci` + `npm run build`)
whose static `dist/` is served by nginx with an SPA fallback to `index.html`.

| File | Purpose |
| --- | --- |
| `Dockerfile` | Multi-stage build. **Build context = repo root** (it copies `frontend/` and `infra/nginx.conf`). |
| `nginx.conf` | Static serving, `gzip_static` + gzip (incl. `application/json`), immutable caching for `/assets/*`, no-cache `index.html`, `/healthz`, SPA fallback, security headers (CSP, Permissions-Policy, nosniff, Referrer-Policy, X-Frame-Options). |
| `docker-compose.yml` | Builds the image and exposes it on <http://localhost:8080>. |

The root `.dockerignore` keeps `node_modules`, `dist`, `tools/`, `docs/`, `frontend/data/geo/raw`,
`.git` and `.claude/` out of the build context. `tools/` must never enter the image.

```bash
# from the repo root
docker compose -f infra/docker-compose.yml up --build      # → http://localhost:8080
make docker-up                                             # same thing

# or plain docker
docker build -f infra/Dockerfile -t pho-thai-frontend .    # = make docker-build
docker run --rm -p 8080:80 pho-thai-frontend
```

## Security headers

- **CSP**: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;
  media-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none';
  base-uri 'self'; frame-ancestors 'none'`. Fonts are self-hosted and there are no CDNs or third-party
  scripts; three.js/WebGL needs no extra directives. If you add an external origin (analytics, a CDN, an
  embed), extend the matching directive here first or the browser will block it.
- **Permissions-Policy** disables camera, microphone, geolocation, payment, USB/serial/HID/Bluetooth, MIDI,
  motion sensors, display capture, WebAuthn and Topics.

nginx `add_header` is **not inherited** by a `location` that sets its own `add_header`. The `/assets/` and
`/index.html` locations add `Cache-Control`, so they repeat the full security-header block. Keep all copies
in sync when editing.

Check the config syntax without building the app:

```bash
docker run --rm -v "$PWD/infra/nginx.conf:/etc/nginx/conf.d/default.conf:ro" nginx:stable-alpine nginx -t
```

## Precompressed assets

`gzip_static on;` serves `foo.js.gz` next to `foo.js` when present. It only helps once the Vite build emits
`.gz` files (e.g. via a compression plugin); without them nginx falls back to on-the-fly gzip.
