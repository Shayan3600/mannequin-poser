# Pinterest OAuth integration contract

Pinterest is an optional, user-authorized live reference panel. It is not a source for scraping,
bulk ingestion, copied image storage, background crawling, or pose indexing.

## Preconditions

- Register the app from a verified Pinterest business account and obtain trial or standard access.
- Register an exact HTTPS callback URI for production.
- Request only `boards:read`, `pins:read`, `boards:read_secret`, and `pins:read_secret`; no write or ads scopes.
- Keep the app ID, app secret, access token, and refresh token in server-side secret storage.

Pinterest documents the business-account and review process in [Connect app](https://developers.pinterest.com/docs/getting-started/connect-app/), and the authorization-code flow, token refresh, and scopes in [Authentication and authorization](https://developers.pinterest.com/docs/getting-started/set-up-authentication-and-authorization/).

## Proposed server routes

| Route | Responsibility |
| --- | --- |
| `GET /api/integrations/pinterest/connect` | Create a single-use, expiring `state` value, bind it to the user's secure session, and redirect to `https://www.pinterest.com/oauth/`. |
| `GET /api/integrations/pinterest/callback` | Require an exact `state` match, exchange the code server-to-server at `/v5/oauth/token`, encrypt tokens at rest, and redirect without placing tokens in the URL. |
| `GET /api/integrations/pinterest/boards` | Proxy a bounded, on-demand board listing for the connected user. |
| `GET /api/integrations/pinterest/boards/:boardId/pins` | Proxy one bounded page of pins after confirming it belongs to the connected account. |
| `DELETE /api/integrations/pinterest` | Delete stored tokens and all locally retained Pinterest metadata. |

The `state` check is mandatory for this app even though Pinterest labels the parameter optional.
Cookies must be `HttpOnly`, `Secure`, and `SameSite=Lax` or stricter. OAuth callback and token
responses must use `Cache-Control: no-store`; secrets and authorization codes must never enter
logs, analytics, browser storage, or client error reports.

## Data boundary

- Fetch boards and pins only after a user action and only for the connected account.
- Render the provider's live thumbnail URL, creator information, and canonical Pinterest link.
- Do not persist image binaries. Keep only the minimum encrypted token state and short-lived page metadata needed for the active session.
- Do not send Pinterest images through pose estimation, create embeddings, or mix them into a permanent search index.
- Remove session metadata immediately on disconnect and handle expired or revoked tokens as a reconnect state.
- Show rate-limit and authorization failures honestly; do not evade limits or silently scrape as a fallback.

These boundaries follow Pinterest's [developer guidelines](https://policy.pinterest.com/en/developer-guidelines), which prohibit automated scraping and restrict storage and redistribution of API material.

## Acceptance criteria

- No Pinterest secret or token appears in the client bundle, URL, logs, or repository.
- A missing, expired, or mismatched `state` rejects the callback without attempting token exchange.
- Revoked and expired tokens produce a reconnect prompt rather than repeated background retries.
- Secret-board scopes are requested only when that feature is enabled and explained to the user.
- Disconnect removes tokens and retained metadata, and no Pinterest image remains in a pose index.
