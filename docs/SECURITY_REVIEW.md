# Security design and residual risks

This overview describes [release 1.3.0](RELEASE_1.3.0.md) and explicitly identified changes in the [unreleased 1.3.1 development build](RELEASE_1.3.1_PREPARATION.md). Follow the
[vulnerability reporting policy](../.github/SECURITY.md) for private disclosure.

The separate [2026-12-30 App Store conformity review](APPSTORE_CONFORMITY_REVIEW_2026-12-30.md) records upstream interface/data-minimization, licensing, scalability and release-accountability questions. It does not change S01–S04 decisions or extend pilot acceptance to public distribution.

## Scope and authentication

`passwords_otp` is an unofficial companion to Nextcloud Passwords. It uses the existing Passwords vault and leaves Passwords source files unchanged. Page access requires an authenticated Nextcloud session. An authenticated, CSRF-protected bootstrap POST obtains the upstream credential after page load. Initial HTML contains no bearer token.

The browser receives the **original Passwords WebUI bearer credential**. Its upstream privileges exceed the actions exposed by this app. A compromised browser, extension or same-origin script may abuse this credential. Neither the JavaScript request allowlist nor the one-use create permission limits what the server accepts with the token. The pilot operator accepted this residual risk for one installation. A narrower upstream credential remains open in [issue #1](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1) (S01). The investigation is deferred until Nextcloud 36 is released as stable. No reduction in token privileges or acceptance of S01 as a final architectural risk is claimed.

## Browser and tab boundaries

- The [tab reservation](../src/ui/tab-lock.mjs) uses an exclusive Web Lock scoped to the Nextcloud installation path within the origin and browser storage partition. HTTPS and Web Locks are required. If the reservation fails, the vault stays closed. A blocked tab loads no accounts. It requires a fresh attempt after the first tab leaves.
- Manually locking the vault or reaching its idle deadline keeps the reservation. Other profiles, storage partitions, devices and separate server addresses have independent reservations. This control coordinates tabs. It cannot enforce a single server session.
- Losing window focus pauses codes and copying. An unfinished form can remain intact while the page stays visible. A hidden or frozen page also clears sensitive inputs and cancels imports. The title and username may remain. Returning requires a session check and restores masked codes. Copying or revealing requires a fresh action.

## OTP and session controls

- TOTP is computed locally using WebCrypto from compatible Passwords records. HOTP and invalid fields produce no TOTP code.
- [RFC 4226 §4, R6](https://www.rfc-editor.org/rfc/rfc4226.html#section-4) specifies a 128-bit minimum and recommends 160 bits for the underlying HOTP algorithm used by [TOTP](https://www.rfc-editor.org/rfc/rfc6238.html#section-3). New 80–127 bit keys require explicit acceptance as a compatibility exception below that minimum. Existing entries remain readable from 40 bits. Decoded length alone cannot establish randomness.
- Masking protects against casual observation. The presenter retains the current code for copying and publishes digits only for an explicitly revealed row. The browser and clipboard remain trusted components. Manual locking clears local state in this tab and attempts to close the Passwords API session. A valid Nextcloud login can still permit reopening without another challenge.
- The [presenter](../src/ap3/ui.mjs) requires a check covering the current 30-second session window and the start of each account's current TOTP period. The period can differ from 30 seconds. During verification and in the final 2.5 seconds of a period, revealing and copying are disabled. An already copied code cannot be recalled.
- Only the read-only [session-status GET](../src/ap9/session-check.mjs) is eligible for one retry after a transport failure or timeout. The [controller](../src/ui/controller.mjs) waits 250 ms, checks that the operation is still current and the page stayed visible, and limits each attempt to five seconds. HTTP errors, invalid responses and a changed session fingerprint end the check. A failed check blocks further vault use. A network error alone cannot establish that the user logged out.
- [Session diagnostics](USER_GUIDE.md#understand-a-session-check-failure) show the stage, failure category and optional HTTP status locally. The app does not persist or transmit the support line. Nextcloud may redirect to login before the message is visible.
- A successful session check says nothing about individual shares. The [account list](USER_GUIDE.md#refresh-shared-accounts) refreshes every 60 seconds while visible, on demand, and before codes return after at least 30 seconds hidden. A failed list refresh locks the vault. A removed share disappears once Passwords omits it from the refreshed list. Server propagation and browser scheduling can delay detection. Rotate any exposed secret at the relying service.
- The inactivity lock clears OTP codes, keys and inputs according to the local idle policy. In the unreleased 1.3.1 development build, the maximum is five minutes even in always-keepalive mode. Server-side session closure is best effort. Successful automatic list requests renew upstream session activity. They do not renew the local deadline, and no periodic `session/keepalive` request is sent.
- For CSE creation, OTP applies Passwords' `user.password.security.hash` setting before sending the request. A value of zero sends an empty hash. A positive length sends only that many hexadecimal characters of the SHA-1 digest. An invalid or missing value blocks the write.
- Passwords API sessions may expire independently of the Nextcloud login. Before opening the create dialog and before writing, session/request is checked. HTTP 403/429 is treated as an API access/rate-limit error, not necessarily an expired Nextcloud login.
- A wrong Passwords CSE master passphrase is only retried for the known upstream **HTTP 401 / ab6e13ba** response. Unrecognized failures, including **HTTP 500 / 033d1943**, are not silently treated as user typing errors.
- On `pagehide`, local OTP state is cleared. The browser cannot guarantee immediate remote token revocation.

## Import and data modification

Treat [QR images](USER_GUIDE.md#import-a-qr-code) and [TOTP setup links](USER_GUIDE.md#import-a-totp-link) as secrets. The browser processes a selected, dropped or pasted still PNG, JPEG or WebP locally (up to 8 MiB, 16 megapixels and 8192 pixels per side). The app does not request camera access, poll the clipboard, upload the image or follow a setup link. The image, file name and raw link stay out of create requests, support details and persistent app state. Delete saved screenshots and clear clipboard history separately. Other applications may retain or sync copies.

The importer rejects detected multiple QR codes, unsupported formats and conflicting fields. Detection can miss damaged or small symbols. It cannot authenticate the issuer. Crop to one code from a trusted source and compare issuer, account, algorithm, digits, period and key length with the service. Changing the import method or hiding the tab cancels the import. A late result cannot reinstate it.

Previewing an import creates no record. The user must confirm the settings, accept any short-key exception separately, enter the service password and explicitly save. The validated key and reviewed fields enter the existing creation flow. The UI cannot edit or delete existing entries. It submits the create request once and checks the stored entry by readback. If the outcome is uncertain, check Passwords before trying again. The app never automatically replays the POST.

## S02 – Shared vault for passwords and TOTP secrets

**Decision (2026-12-30): accepted residual risk.** Keep the existing Passwords record, sharing model and local TOTP generation. The `client.ios.otp` field lets compatible Android, iOS and web clients use the same entry. An OTP-only encryption format would require changes to those clients. We will retain the shared format and avoid a second key and permissions system.

Anyone who obtains the decrypted record including its OTP field can obtain both the password and the TOTP secret. A Passwords master password and client-side encryption protect the vault where enabled. Once the record is decrypted, both secrets are available together. An extra prompt in the web companion alone cannot enforce separation across clients.

Operators should assess this trade-off for their deployment. For accounts requiring independent factors, keep the second factor outside Passwords, for example on a hardware security key registered directly with the target service. Revisit this decision if compatible clients adopt independent protection for shared OTP fields. The separate [WebUI credential scope issue](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1) remains open.

System clipboards, extensions, local time accuracy and users' device security also matter.

## S03 – Short TOTP keys

**Decision (2026-12-30): accepted residual risk.** Keep the limits described in [OTP and session controls](#otp-and-session-controls). Existing personal and shared entries remain readable from 40 bits to preserve access across clients. New entries and imports in this app require at least 80 bits and explicit confirmation below the 128-bit minimum in RFC 4226. This exception accepts shorter issuer-provided secrets for compatibility. It does not make them compliant.

Only the issuer can provision a matching replacement secret. Where possible, enrol again with a longer key. [Issue #46](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/46) tracks an optional local warning for existing short keys. This decision leaves storage, sharing and runtime behaviour unchanged.

## S04 – Server-side session closure and inactivity

**Decision (2026-12-30): retain immediate local locking and schedule a five-minute maximum inactivity period for the next release.** The intended workflow is to unlock the vault, copy a TOTP code and continue to the target service. Five minutes is sufficient for this workflow. A later login after inactivity requires reopening the vault.

Source inspection of the [official Passwords 2026.11.20 release](https://apps.nextcloud.com/apps/passwords/releases?platform=35) established that `SessionService::load()` checks the last update timestamp against the per-user `user.session.lifetime` (default 600 seconds). The API middleware calls `SessionService::save()` after normal API responses, including password list requests. Consequently, successful automatic account refreshes extend the upstream inactivity deadline. For the temporary WebUI token, `ApiTokenHelper::createToken()` sets expiry to the configured lifetime plus 120 seconds, and `SessionService::refreshTemporaryToken()` can extend it. A successful `session/close` deletes the old API session; it does not guarantee revocation of the WebUI token. An interrupted close cannot guarantee remote invalidation.

In 1.3.0 the local deadline follows the Passwords idle policy and may be disabled by `client.session.keepalive = 0`. Preserve automatic list refreshes to detect revoked shares. The 1.3.1 development build implements [issue #48](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/48): always apply a local maximum of 300 seconds of inactivity, honour shorter Passwords limits and stricter activity policies, and never reset the deadline for automatic refreshes or session checks. Local locking remains immediate and server-side closing remains best effort. The upstream session/token limitation remains a residual risk, including when a request fails or the browser terminates. Issue #1 remains independent.

This decision is implemented in development source. The production user-specific settings and runtime server expiry were not measured. See [next-release verification](RELEASE_1.3.1_PREPARATION.md) for the pending version-specific live acceptance. The published 1.3.0 code remains unchanged.

## Operations and compatibility

The [1.3.0 production AIO upgrade](VALIDATION_1.3.0.md) used the compiled, unsigned TAR.GZ. All 21 browser checks passed on that installation. Production import checks stopped at preview and cancellation. Saving and independent TOTP comparison were tested in the [earlier development lab](RELEASE_1.3.0.md#isolated-nextcloud-lab).

A private staging directory in the web root [blocked the core scan](VALIDATION_1.3.0.md#core-integrity-incident). Keep backups private outside the web root. Move any temporary swap directory out immediately, run `occ integrity:check-core -v` before browser tests and repeat after cleanup. Avoid widening backup permissions or disabling integrity checks. Follow the [upgrade checklist](INSTALLATION.md#manual-aio-upgrade). Core verification, release digest comparison and [Nextcloud app signing](APPSTORE_PACKAGING.md) cover different checks.

The separate [ZIP installer](AIO_MANUAL_INSTALL.md) verifies the supplied digest and records the manifest's source commit. It requires an existing group or explicit all-user scope. It does not upgrade an existing OTP app. Rollback normally requires the exact recorded installation; emergency disable after an AIO update still requires the same persistent app volume, original receipt and unchanged own files, and does not restore database state.

The PHP adapter uses **internal, potentially unstable Passwords interfaces** (ApiTokenHelper, EnvironmentService). Newer upstream versions must be tested independently. No general third-party production certification, App Store signing or security audit is claimed.

Please report vulnerabilities privately. Do not publish credentials, OTP setup keys, tokens or raw network requests.
