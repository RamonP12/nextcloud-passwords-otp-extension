# Security design and residual risks

This is a technical overview, **not** a substitute for the [vulnerability reporting policy](../.github/SECURITY.md).

## Scope and authentication

passwords_otp is an unofficial companion to the existing Nextcloud Passwords app. It does not modify the Passwords source or hold a separate vault. Page access requires an authenticated Nextcloud session; an authenticated CSRF-protected bootstrap POST obtains the necessary upstream client credential **after** page load, rather than embedding it directly in initial HTML.

In [version 1.2.0](RELEASE_1.2.0.md), the browser receives the **original Passwords WebUI bearer credential**. Its upstream privileges are broader than reading TOTP codes or creating an entry. A compromised browser, extension or same-origin script may abuse this credential. The JavaScript request allowlist and create-once authorization logic **do not provide server-side privilege reduction**. The limited AIO pilot operator explicitly accepted this remaining risk; it is not eliminated or generally approved.

## OTP and session controls

- TOTP is computed locally using WebCrypto from compatible Passwords records. Only validated TOTP fields are used; HOTP and invalid fields are not misrepresented as TOTP.
- [RFC 4226 §4, R6](https://www.rfc-editor.org/rfc/rfc4226.html#section-4) specifies a 128-bit minimum and recommends 160 bits for the underlying HOTP algorithm used by [TOTP](https://www.rfc-editor.org/rfc/rfc6238.html#section-3). In 1.2.0, new 80–127 bit keys require explicit acceptance as a compatibility exception below that minimum. Existing entries remain readable from 40 bits. Decoded length alone cannot establish randomness.
- Masking protects against casual observation. The presenter retains the current code for copying and publishes digits only for an explicitly revealed row. The browser and clipboard remain trusted components. Manual locking clears local state in this tab and attempts to close the Passwords API session. A valid Nextcloud login can still permit reopening without another challenge.
- The app checks server-side Nextcloud session validity before each new 30-second slot and on focus. After focus returns, a successful check restores masked codes. Both copy controls require a new action after the check. A code from the currently verified slot may remain visible until it expires, and already copied codes cannot be revoked.
- Version 1.2.0 [refreshes the account list](USER_GUIDE.md#refresh-shared-accounts) to detect sharing changes. Revocation takes effect in the app once Passwords omits the record from the refreshed list. Browser scheduling and server propagation can delay detection. To revoke a known secret, rotate it at the relying service.
- The inactivity lock clears OTP codes, keys and inputs according to the Passwords idle policy. Server-side session closure is best effort. Automatic list requests may affect upstream session activity. They do not renew the local deadline, and no periodic `session/keepalive` request is sent.
- For CSE creation, OTP applies Passwords' `user.password.security.hash` setting before sending the request. A value of zero sends an empty hash. A positive length sends only that many hexadecimal characters of the SHA-1 digest. An invalid or missing value blocks the write.
- Passwords API sessions may expire independently of the Nextcloud login. Before opening the create dialog and before writing, session/request is checked. HTTP 403/429 is treated as an API access/rate-limit error, not necessarily an expired Nextcloud login.
- A wrong Passwords CSE master passphrase is only retried for the known upstream **HTTP 401 / ab6e13ba** response. Unrecognized failures, including **HTTP 500 / 033d1943**, are not silently treated as user typing errors.
- On pagehide, local OTP state is immediately cleared; closing the upstream session is best-effort only.

## Data modification

Version 1.3.0 accepts one [QR image](USER_GUIDE.md#import-a-qr-code) or setup link. Treat both as secrets. The image, file name and raw link stay out of create requests, support details and persistent app state. Only the validated key and reviewed fields enter the existing creation flow alongside the service password. The app cannot erase copies held by the operating system or other applications. Detection can miss damaged or small symbols. Crop to one code from a trusted service and check the preview before saving.
The UI only creates new Passwords entries; it cannot edit or delete existing ones. New records are validated, sent once and checked by readback. An uncertain POST acknowledgement is not automatically retried, to avoid duplicate entries. Client-side allowlists remain defense in depth, not a true permission boundary.

Passwords and OTP secrets stored in the same vault may be compromised together. System clipboards, extensions, local time accuracy and users' device security also matter.

## Operations and compatibility

The [1.3.0 production AIO upgrade](VALIDATION_1.3.0.md) used the compiled TAR.GZ. A private staging directory in the web root blocked the core scan. Follow the [upgrade checklist](INSTALLATION.md#manual-aio-upgrade) to remove temporary files from the scan path while keeping the backup private.

The separate [ZIP installer](AIO_MANUAL_INSTALL.md) verifies the supplied digest and records the manifest's source commit. It requires an existing group or explicit all-user scope. It does not upgrade an existing OTP app. Rollback normally requires the exact recorded installation; emergency disable after an AIO update still requires the same persistent app volume, original receipt and unchanged own files, and does not restore database state.

The PHP adapter uses **internal, potentially unstable Passwords interfaces** (ApiTokenHelper, EnvironmentService). Newer upstream versions must be tested independently. No general third-party production certification, App Store signing or security audit is claimed.

Please report vulnerabilities privately. Do not publish credentials, OTP setup keys, tokens or raw network requests.
