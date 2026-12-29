# IPS pinned relay (isolated candidate; not deployed)

The current Supabase relay returned 502 and its function logs reported a certificate error. Direct strict HTTPS from the test cloud delivered the exact official PDF, so the initial route remains an upstream TLS/runtime issue rather than browser rendering. This optional Worker candidate uses Cloudflare's normal fetch TLS validation and only the fifteen existing SHA-pinned public timed booklets; the external host and URL come from the immutable IPS manifest, never the user. It validates exact size/hash before sending a response, rejects redirects, never forwards authenticated headers, and uses no remote PDF storage or application database. It requires the official Cloudflare rate limiting binding, scoped to the connecting IP; limits are per Cloudflare location, not global. No Worker or DNS route is created by this source, and the current IPS app does not point at it.

Validation: `node --test tests/naec-worker-relay.test.mjs`. The separate strict HTTPS smoke script checks an official booklet in transient memory only:
`node workers/naec-pinned-relay/smoke.mjs`. This proves the handler's web-standard logic against the actual official bytes in the test environment, **not** a deployed Cloudflare edge's certificate behavior.

Before any use: authorize an isolated Cloudflare Worker deployment and allocate a unique rate-limit namespace; verify on the actual Cloudflare edge that the exact official bytes load with TLS intact; verify CORS from IPS, rate limits and no-store; only then consider a narrowly allowlisted optional client transport/CSP update. Do not turn off TLS checks, republish a static booklet mirror, or relax the existing timer/hash checks. Keep the official download + locally verified file recovery path available and retain the current Supabase relay until a replacement is verified.

References: https://developers.cloudflare.com/workers/runtime-apis/fetch/ and https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/.

An optional local workerd runtime test uses a separate, pinned Miniflare install (not an IPS production dependency):
```sh
npm install --prefix /tmp/ips-worker-runtime --ignore-scripts --save-exact miniflare@4.20260730.0
node workers/naec-pinned-relay/runtime-smoke.mjs /tmp/ips-worker-runtime/node_modules/miniflare/dist/src/index.js
```
It verifies the actual local rate-limit binding (two allowed, third rejected) and exact official bytes through a mocked outbound service, with both source hosts fetched only through strict HTTPS. The older installed runtime uses compatibility date 2026-07-30; redirect mode is deliberately manual with status-200 enforcement so neither older nor current Workers follow a redirect. No real Cloudflare edge connection is exercised by this test.
