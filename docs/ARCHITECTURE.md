# Architecture overview

`passwords_otp` is an independent Nextcloud application with its own navigation entry, PHP controller and compiled assets. The **Vue edition** uses Vue 3 and Nextcloud Vue components. The app uses a Passwords dependency service and a prerequisite migration. There is **no separate OTP database or OTP data-schema change**; Nextcloud maintains normal migration/job bookkeeping.

## Request and data flow

1. A valid Nextcloud browser session is required for the page and a CSRF-protected, non-cacheable bootstrap POST. Initial page state contains URLs and a session fingerprint, not the Passwords token.
2. The dependency service verifies Passwords installation, global enablement, matching supported versions and the required methods before the PHP adapter acquires credentials. Per-user authorization is checked separately. The adapter still uses Passwords' internal `ApiTokenHelper` and `EnvironmentService`, checking authenticated user context and impersonation.
3. The browser controller validates the same-origin HTTPS configuration, creates the pinned upstream client, clears the bootstrap credential references and opens the original Passwords API session.
4. The domain session completes supported vault/CSE challenges, reads the idle policy, and parses compatible `client.ios.otp` records. It imports non-extractable WebCrypto keys; only public account metadata leaves the session snapshot.
5. A framework-independent `TotpPresenter` controls code windows, session proofs, the local countdown and copying. The Vue list renders its display snapshots.
6. Creating an entry requires an explicit save action, fresh authorization, field validation, the existing one-use API permit, exactly one attempted create operation, and readback verification. An uncertain result blocks retries until a new session.

The interface has no operation for updating or deleting existing records and no HOTP counter-write flow. Manage sharing and subsequent changes through the original Passwords app.

## Source orientation

| Location | Responsibility |
| --- | --- |
| `templates/main.php`, `src/main.js` | Small PHP mount point, initial-state consumption and Vue application startup |
| `src/App.vue` | Nextcloud application layout, status presentation, component composition and lifecycle event wiring |
| `src/components/` | Vault authentication, OTP account list, and new-entry dialog using Nextcloud Vue controls |
| `src/ui/controller.mjs` | Framework-independent startup, unlock, create, error and page-lifecycle orchestration |
| `src/ui/dom-safety.mjs` | Small scoped, synchronous erasure boundary before Vue's queued rendering or a BFCache snapshot |
| `src/l10n/` | Nextcloud language selection, English fallback and the bundled German and English catalogs |
| `src/ui/messages.mjs` | Finite public error vocabulary; arbitrary upstream exception text is not rendered |
| `src/ap1/` | Existing bootstrap, transport, upstream client and domain-session implementation |
| `src/ap2/` | OTP parsing, safe public metadata, search and list notice text |
| `src/ap3/totp.mjs` | Existing local WebCrypto TOTP calculations |
| `src/ap3/ui.mjs` | DOM-independent `TotpPresenter`, time/authorization guards and trusted-click clipboard operation |
| `src/ap9/` | Nextcloud browser-session/fingerprint verification |
| `src/ap12/` | Existing API route allowlist, input validation and create-once domain behavior |
| `lib/` | Dependency migration and runtime guard, legacy job cleanup, controller/CSP/asset loading and isolated Passwords token adapter |
| `vite.config.js`, `scripts/release.py`, `scripts/appstore_package.py` | Compilation, exact output inventory, dependency notices, checked ZIP/TAR construction and explicit signing gates |

The historical `ap*` names identify implementation work packages, not release versions or a deployment sequence. They remain on unchanged domain modules to avoid unnecessary changes to authentication and cryptography.

## Passwords dependency lifecycle

First registration uses a no-schema migration to reject an unavailable Passwords
dependency. The controller, bootstrap and session-status routes use the
request-time guard. App activation and group scope survive an unavailable
dependency. If a legacy scheduled job runs, it removes its old registration.
Read [dependency lifecycle](DEPENDENCY_LIFECYCLE.md) for the published 1.1.3
behavior and current rules.

## Vue and sensitive state

The controller owns the inactivity deadline and enforces it before updating protected content or starting guarded operations. In the 1.3.1 development build, `readIdlePolicy()` in [session.mjs](../src/ap1/session.mjs) always supplies a bounded policy: the shorter of 300 seconds and a valid Passwords duration of at least 30 seconds, or 300 seconds if absent or invalid. Always keep alive no longer disables the local timer. Request-only activity remains stricter. The policy requires no new server requests or per-user server-side state. The original upstream session can still be extended by list refreshes. It clears the UI and invalidates the vault immediately on expiry. The controller and session objects are plain closures/classes. They are not placed in `reactive()`, a deep Vue proxy, Pinia, a router store or persistent browser storage. The domain classes retain native private fields for keys and state. `App.vue` uses a shallow reference to public display state; this includes short-lived displayed OTP codes, but not the underlying OTP seed, WebCrypto key, upstream client or token.

Form components necessarily hold short-lived input values. Passwords, master passphrases, secondary codes and setup secrets are cleared on submission, closing, hiding, teardown and terminal failure paths. The controller copies request values into its own short-lived request object before clearing the caller's form object, then clears those values in `finally` blocks. JavaScript reference clearing is not a guarantee of physical memory erasure by the browser.

Vue batches DOM updates. `clearSensitiveDom()` therefore synchronously erases displayed codes and secret inputs and hides protected app content on revocation/navigation. Its selectors are restricted to this app and its explicit dialog portal. State-driven Vue rendering performs normal teardown; the helper does not remove Vue-managed nodes. A render-revision signal repairs the view if the next authorized code happens to equal the cleared value.

## Changes in 1.3.0

- `src/components/QrImageImport.vue` handles a file selection, a drop or a paste inside the QR area. The component retires the file input and invalidates pending work when the form clears. It ignores stale results even when the browser cannot interrupt a decode.
- `src/ap12/qr-image.mjs` checks the MIME type, signatures and dimensions of still PNG, JPEG and WebP files before bitmap allocation. Bounds are 8 MiB, 16 million pixels and 8192 pixels per side. It checks the decoded dimensions again, reduces the longest scan side to at most 2048 pixels and runs the bundled `qr/decode.js` batch decoder. Exactly one decoded string goes through the same TOTP link parser as a pasted URI. The app clears its byte and pixel arrays, releases the canvas and bitmap, and returns fixed error keys on failure.
- `src/ap12/otpauth.mjs` decodes a single TOTP provisioning link locally. It separates the canonical key from the frozen review profile. The form discards the URI on review and passes only the key, selected metadata, service password and confirmations to the create path. The domain revalidates the settings, takes a snapshot before awaiting authorization and checks the readback against the reviewed fields. No new API route or permission is required.
- `src/ap9/session-check.mjs` returns true only for a matching authenticated session. It classifies a failed proof with a fixed reason and an optional numeric HTTP status. The controller adds an allowlisted stage and shows the resulting line only on the locked page. It retains no raw response, fingerprint, URL, account, token or exception in the diagnostic. Each GET has a five-second deadline that includes reading the response body.
- The create path records a failed session check only for the current attempt. It waits for the domain to determine whether the POST may have reached Passwords before presenting a failure. An ambiguous write retains the warning and blocks a second submission.

### One active OTP tab

Before the first session check, credential bootstrap or Passwords client construction, the controller calls `src/ui/tab-lock.mjs`. It requests an exclusive [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) with `ifAvailable: true`. Simultaneous starts compete in the browser. A blocked page never queues, polls or takes over automatically. The retry button reloads the page and repeats the normal startup checks. Missing or restricted Web Locks stop startup.

The browser scopes locks to its storage partition and origin. The public name uses a fixed app prefix and the installation path from the validated bootstrap URL, normalizing the optional `index.php`. It contains no user ID, fingerprint, credentials, query or fragment. All logins at that installation in the same partition contend for one reservation. Other origins, devices and profiles remain independent. This coordinates cooperating app pages. Nextcloud and Passwords still enforce access.

The lock callback remains pending across blur, freeze, manual vault lock and inactivity. A separate document lifetime ends on page exit or unmount after local cleanup, without waiting for remote revocation. The browser can also release the lock when a document is destroyed. A history restore stays locked until reload. A late grant cannot restart a stopped controller. Unexpected lock loss terminates the active vault and preserves the warning for a possibly submitted save.

### Session status decisions

Version 1.3.0 checks the user and Passwords prerequisites once per session-status request. The check never acquires an API token. The controller returns only the public result below and keeps the adapter's internal reasons private.

| Result | Session-status response | Browser decision |
| --- | --- | --- |
| Active session with access | HTTP 200, authenticated and a session fingerprint | Accept only a valid fingerprint matching the original page. A different valid fingerprint invalidates that page. |
| No signed-in user | HTTP 401, authenticated false | Invalid session. |
| Access denied, including group restrictions, impersonation or conflicting user contexts | HTTP 403, denied | Refuse access. A 403 from an older server can also cover an internal error. |
| Dependency unavailable, missing session ID for a signed-in user or internal exception | HTTP 503, unavailable | Verification failed. Login state remains unknown. |

Nextcloud middleware can reject a request before the controller runs. The browser treats HTTP 401 as rejected authentication and HTTP 403 as denied access. A transport failure, timeout, rate limit, server error or unusable reply cannot prove logout. A failed current check clears the vault once any eligible retry is exhausted.

### One retry for session-status

Only the read-only `GET session-status` can repeat. The transport marks a first fetch rejection with `TypeError` before a response, or expiry of its own deadline, as eligible. Fetch can report several transport or browser policy failures alike. The app cannot infer their precise cause. Explicit cancellation, HTTP errors including 429 and 5xx, malformed data, body decoding failures and mismatched identities never qualify. A public diagnostic reason alone cannot trigger a retry.

The controller waits 250 ms and rechecks the active vault, visibility and inactivity deadline before the second GET. Hiding the tab or replacing the current presentation invalidates the pending retry. Lock and page exit abort outstanding session checks. A retry cannot extend the inactivity deadline or certify a later code period. Failure of the second GET ends that check and supplies its diagnostic. No bootstrap, Passwords API operation, save or readback is replayed. A failed proof after a write still triggers the uncertain-save warning.

The presenter clears codes and blocks copying during verification. A new focus event may supersede an unfinished check. A rejected login, changed fingerprint or denied access still locks the same vault immediately. An obsolete success or inconclusive result cannot release codes for the newer request. Results from a replaced vault cannot affect its successor.

### Focus, background tabs and suspension

A window blur invalidates the presenter's pending calculations, disclosure state, codes and clipboard feedback. A visible window continues its 60-second account check. It cannot display or copy codes while unfocused. Only a hidden or frozen page also clears secret inputs on a background transition.

Visibility and freeze events share the start of the first interruption. The controller waits for the end of both conditions, checks the inactivity deadline and applies the 30-second account refresh threshold. An early focus event cannot bypass this sequence. A resume or visibility notification invalidates the old code window even if the browser omitted the earlier event. A stale success cannot release codes. A confirmed rejection for the current vault still locks it.

## Preserved OTP and session invariants

- One presenter owns the clock/cache for the authorized snapshot; row components do not independently perform authorization requests.
- The presenter publishes mask characters for valid codes until one row is explicitly revealed. Reveal and copy share the same time, account and session guards. Only the presenter reads the cached digits for copying. The disclosure state is cleared on a new snapshot or authorization window, focus loss, filtering the row out or opening the create dialog.
- Manual locking uses the terminal session cleanup path even when a request is pending. It clears sensitive state and prevents late results from reopening the app. Completion of the upstream close is best effort. A pending write retains its uncertain outcome warning.
- For new entries, the form and create logic check the decoded Base32 length. Changing the secret resets short-key consent synchronously. The confirmation is checked before writing and excluded from the Passwords payload.
- The same clock checks the age of the last Passwords list request, including when the account list is empty. A visible vault revalidates at 60 seconds, on return after at least 30 seconds hidden, or on manual refresh. A delayed clock tick cannot authorize a stale clipboard action. Hidden tabs do not start periodic list requests.
- Refresh clears codes and invalidates pending calculations before any network wait. Nextcloud checks bracket the existing read-only `password/list` request. The session drops the previous keys before reading and replaces the entire account and key set after parsing. A failed check locks the vault. Refresh and creation are mutually exclusive. A verified create readback also supplies a fresh list.
- New mandatory 30-second windows, individual account-period boundaries, backward time changes, visibility restoration and focus changes require appropriate session verification.
- Asynchronous verification is bound to its request start and generation. A delayed response or HMAC completion cannot authorize a later window or revive a terminated session.
- Search changes visibility without resetting authorization or recomputing valid codes. Hidden search results cannot be copied.
- The displayed code and separate copy button share the same handler. Both support click, Enter and Space. Clipboard invocation is synchronous within that action, with a fresh validity check and at least **2.5 seconds** remaining. Leading zeroes are preserved as strings.
- While focus or session verification is pending, the code is hidden, copying is disabled and the interface announces the check. Copying requires a fresh action after verification.
- Page navigation and BFCache restoration clear local sensitive state and require reload; upstream server-session closure remains best effort.

`NcDialog` uses the application's explicit action buttons, prevents ordinary cancellation during save while keeping manual locking available, and disables this dialog's entrance/exit transitions to avoid delayed focus-trap activation during rapid navigation. A small keyboard guard provides immediate containment, including a focused busy status. Its dedicated portal is placed at body level so the real Nextcloud header cannot cover the modal. Form Enter does not implicitly create an entry; Enter or Space on **OTP speichern** remains available. A tab switch clears the password and OTP secret and shows a notice when either field had a value. The title and username stay available.

## Build and release boundaries

Vite compiles the Single File Components in `.build/vite/` and verifies the output before copying **`js/app-131-dev.mjs`** and **`css/app-131-dev.css`** into the served paths. PHP loads the JavaScript as an ES module. Dependencies are bundled locally; there is no runtime CDN, router requirement or Node.js service.

The build writes `.build/bundle-modules.json` with actual module inputs, hashes of both output assets, production mode and a complete hash inventory of `src/`, `package.json`, `package-lock.json` and `vite.config.js`. Changes during compilation or after compilation invalidate the candidate. External runtime imports and application inputs outside `src/` are rejected, including browser-test fixtures. The release script cross-checks these against the explicit license inventory, permits only the fixed runtime file set, and constructs deterministic ZIP and TAR archives with the same `BUILD.json` and complete third-party notices. Archive checks also enforce size limits, safe paths, no symlinks, file hashes and a source-commit identity. Packaging requires a clean committed checkout.

This source includes the `appinfo/info.xml` bugs URL identified in PR #5. Reviewed TAR/signing preparation incorporates and corrects the draft PR #9 approach: Nextcloud 35 signature hashes use relative paths without leading slashes. The signed path requires the exact runtime files, cryptographic verification and a real Nextcloud certificate-trust check. Ordinary GitHub artifacts remain unsigned; historical tags/assets are unchanged. See [App Store packaging](APPSTORE_PACKAGING.md).

See [Third-party notices](../THIRD_PARTY_NOTICES.md), [Development](DEVELOPMENT.md) and the [migration report](NEXTCLOUD_VUE_MIGRATION.md).

## Unchanged security boundaries

The upstream WebUI bearer token is broader than this app's operations; client-side route restrictions cannot narrow its server-side scope. Passwords and TOTP seeds in one vault are not independent factors against vault compromise. Browser extensions, clipboard history and same-origin compromise remain relevant, and internal upstream Passwords APIs can change on upgrades.

See [Security review](SECURITY_REVIEW.md) and [Security Policy](../.github/SECURITY.md). The UI framework change does not resolve these architectural limits.
