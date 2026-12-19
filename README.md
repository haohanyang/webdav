# WebDAV Server

A minimal WebDAV server with a React file browser, protected by Auth0 single sign-on.

## Features

- WebDAV protocol support (PROPFIND, GET, PUT, DELETE, MKCOL, COPY, MOVE, etc.) under `/dav`
- Browser file manager (browse, upload, download, rename, delete) (files open in a new tab via a short-lived signed link)
- Auth0 SSO only: Authorization Code + PKCE in a popup window, no client secret, no server-side sessions
- **Browser only.** There is no username/password auth, so native WebDAV clients (Finder, Explorer, rclone, ...) cannot connect. Requests to `/dav` need an Auth0 access token.

## Environment Variables

| Variable                 | Description                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `WEBDAV_DIR`             | **(Required)** Path to the directory to serve                                           |
| `WEBDAV_PORT`            | Port to listen on (default: `8080`)                                                     |
| `WEBDAV_PREFIX`          | URL path prefix for the WebDAV endpoint (default: `dav`)                                |
| `WEBDAV_NO_AUTH`         | Set to any value to disable authentication (instead of the SSO variables below)         |
| `WEBDAV_OIDC_ISSUER`     | Auth0 issuer, e.g. `https://your-tenant.us.auth0.com/`                                  |
| `WEBDAV_OIDC_CLIENT_ID`  | Client ID of the Auth0 **Single Page Application**                                      |
| `WEBDAV_OIDC_AUDIENCE`   | Identifier of the Auth0 **API** (audience) that access tokens are issued for            |

Set either `WEBDAV_NO_AUTH`, or the three `WEBDAV_OIDC_*` variables. Any user who can sign in to your Auth0 application is allowed, so disable sign-ups in Auth0 if the tenant is open to the public.

## Auth0 setup

1. **APIs → Create API.** Set an identifier (e.g. `https://webdav.example.com`); this is `WEBDAV_OIDC_AUDIENCE`. Keep RS256 signing. Without an API audience Auth0 issues opaque access tokens, which the server cannot verify.
2. **Applications → Create Application → Single Page Application.** Copy the client ID. In its settings add:
   - **Allowed Callback URLs:** `https://your-host/auth/popup-callback` (and `http://localhost:8080/auth/popup-callback` for local use)
   - **Allowed Web Origins** and **Allowed Origins (CORS):** `https://your-host` (the token exchange runs in the browser)
3. Run the server:

```bash
export WEBDAV_DIR=/path/to/files
export WEBDAV_OIDC_ISSUER=https://your-tenant.us.auth0.com/
export WEBDAV_OIDC_CLIENT_ID=xxx
export WEBDAV_OIDC_AUDIENCE=https://webdav.example.com

go run .
```

Notes:

- The login session lives in the tab's `sessionStorage`: it survives reloads, not closing the tab. Token lifetime is controlled by the API's settings in Auth0.
- "Sign out" clears the local session only; the Auth0 session stays, so the next sign-in popup usually completes without asking for credentials.
- Browser popup blockers apply only if sign-in isn't started by a click, which it always is here.

## Building

The web app is built with Vite and embedded into the Go binary, so build it first:

```bash
cd web && npm ci && npm run build && cd ..
go build -o webdav .
```

For development, run the Go server (e.g. with `WEBDAV_NO_AUTH=true WEBDAV_DIR=./testdir`) and `npm run dev` in `web/`; Vite proxies `/dav` and `/config.json` to `localhost:8080`.

### Docker Compose

```yaml
services:
  webdav:
    image: haohanyang/webdav
    ports:
      - "8080:8080"
    environment:
      WEBDAV_DIR: /data
      WEBDAV_OIDC_ISSUER: https://your-tenant.us.auth0.com/
      WEBDAV_OIDC_CLIENT_ID: xxx
      WEBDAV_OIDC_AUDIENCE: https://webdav.example.com
    volumes:
      - /path/to/my/data:/data
```
