# Lead collection

React + TypeScript frontend served by a Cloudflare Worker, with D1 for accounts and leads. The public form is **disabled by default** and is controlled in the administrator portal. All brand, product, image, policy and consent wording are placeholders or empty and must be reviewed before release. Do not deploy with real data until the items below are resolved.

## Before launch

- Confirm the product, business identity, copy and image in the admin portal. Supply a real privacy policy URL there. Images are supplied as HTTPS links; this version does not upload image files.
- Have qualified counsel review the disclosure and the separate requirements for calls or texts for the actual business and destinations. The single unchecked checkbox records agreement to the configured disclosure; it does not independently model separate calling or texting permissions. Do not use it to represent permissions the reviewed wording does not obtain. If separate permissions are required, implement them before enabling the form.
- The administrator can enable the form in test mode without a disclosure or privacy URL. Test submissions must use fictional information; they are marked as test leads and participate in rotation. No consent is recorded for them. Before collecting real information, review the English disclosure and privacy policy and explicitly enable production mode in the admin portal. The server records the exact disclosure, a content-derived version and consent timestamp for production submissions. The old FORM_ENABLED, DISCLOSURE and DISCLOSURE_VERSION Worker variables are no longer used.
- Decide and document retention periods, access request handling, deletion procedures, account recovery and buyer credential delivery. There is no automated retention or deletion job in this version. Limit D1 and Cloudflare account access to authorized administrators and delete data using controlled D1 operations under the agreed policy; deletion is irreversible. Buyer password changes and account recovery require administrative operational intervention.
- Review Cloudflare request logging, analytics, backups and access policies to ensure they do not retain personal information beyond the agreed policy. Form data and passwords are sent in request bodies, not ordinary HTTP URLs; the device SMS URI necessarily contains the destination number. Do not log request bodies or SMS URIs.
- The IP-based limits are a basic abuse control, not a distributed bot defense. Configure Cloudflare WAF/rate limiting appropriate to production, and review accessible login controls and monitoring.

## Setup

1. Install dependencies with `npm ci`. Create a D1 database with `npx wrangler d1 create lead-collection` and put its database ID in `wrangler.jsonc`.
2. Apply migrations: `npx wrangler d1 migrations apply lead-collection --remote`. Run `npm run build` then `npx wrangler deploy` after configuring the variables above. HTTPS is required for secure session cookies.
3. Configure `ADMIN_USERNAME` and `ADMIN_PASSWORD` as encrypted Worker secrets in Cloudflare. The password must be 6–128 characters; use a unique strong password. Sign in using those values. The administrator record is created on first login. Never put credentials in source control, URLs or logs. Changing the secrets changes future login credentials; existing sessions can remain valid for up to eight hours.
4. Sign in at `/portal`, create buyers, and exchange temporary credentials securely. Buyer accounts start enabled. Administrators can rename or delete buyers and reset their passwords. Deleted accounts cannot sign in or receive leads; their historical assignments are retained and usernames remain reserved. Password resets end existing sessions. Paused buyers cannot sign in and do not receive new leads; prior assignments remain unchanged. Use the admin control to assign pending leads, in batches of up to 100; repeat until none remain. New submissions can be allocated between batches.

For local work, run `npx wrangler d1 migrations apply lead-collection --local`, `npm run build`, and `npx wrangler dev --local`. Alternatively run Vite with `npm run dev` while the local Worker runs on port 8787. Use local-only administrator credentials and a reviewed test disclosure; never use real customer data locally.

## Verification and design

Run `npm run build` and `npm test`. `tests/integration-local.mjs` is a local Worker integration smoke test that creates an admin and test accounts and expects a fresh local D1 database, with test-only `ADMIN_USERNAME=admin` and `ADMIN_PASSWORD=abc123` variables. The test enables the form with test-only content through the admin API. It submits concurrent test data; never run it against production.

A unique request ID prevents repeat inserts, including a retry after refresh in the same browser tab. New, separate submissions use a new ID. SQLite triggers update the lead and global round-robin cursor within each atomic write; D1 serializes writes. Pending leads are processed oldest first. Selection wraps by buyer ID and skips paused buyers. Lead details and all buyer access checks are enforced on the server. Session cookies are HttpOnly, Secure, SameSite=Strict, and expire after eight hours; state-changing requests require a same-origin Origin header.

The buyer SMS link uses the device's registered SMS application. The system does not send messages or track whether a message was sent. Actual SMS app behavior varies by device and must be checked on target devices before release.
