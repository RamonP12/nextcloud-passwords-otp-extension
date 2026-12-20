# Passwords OTP Generator 1.3.0

## Changes since 1.2.0

- **Import one TOTP account** from a [QR image](USER_GUIDE.md#import-a-qr-code) or a [setup link](USER_GUIDE.md#import-a-totp-link). Paste a screenshot, drop a file or select a still PNG, JPEG or WebP. The app checks the image locally. Crop it to one code and clear stored screenshots and clipboard history afterwards.
- **Review before saving.** Confirm the issuer, account, algorithm, digits, period and key length. The service password is still required. Short keys need separate approval. Import creates a new Passwords entry and does not edit existing entries.
- **One active OTP tab** per Nextcloud installation in each browser profile and storage partition. Close the original tab before choosing **Try again** in another. Locking the vault keeps the tab reserved.
- **Window and tab changes.** Losing focus pauses codes and copying. Returning requires a session check. Hiding the tab or freezing the page also clears sensitive form inputs and cancels pending imports.
- **Session checks.** The app can retry the read-only session check once after a network failure or timeout. HTTP errors and invalid sessions are final. A local diagnostic can help identify the cause. An interrupted create request is never replayed automatically. Shared accounts still refresh every 60 seconds while visible.

## Compatibility and upgrade

Use Nextcloud 35, PHP 8.3–8.5, an enabled stable Passwords build in the
2026.11.20–2026.11.29 range and **HTTPS with Web Locks**. The installer tools
require Passwords 2026.11.20. A browser unable to reserve a tab keeps the vault
closed. Close old OTP tabs before switching versions.

For a manual upgrade from 1.2.0, use the compiled **passwords_otp-1.3.0.tar.gz**.
The **passwords_otp-1.3.0.zip** is for the version-matched installer tools.
Check the matching SHA-256 file and the source commit in `BUILD.json`.
The source snapshots require a build. Both compiled archives have a single
`passwords_otp/` root. They are unsigned for Nextcloud and carry
`production_approved=false`. [App Store signing](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/14)
and the [Passwords WebUI token scope](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1)
remain separate concerns.

Preserve a recoverable backup, the current activation state and group scope.
Replace only the app directory using the normal Nextcloud app upgrade process.
The AIO Python installer is for first installs only. No OTP schema or record
conversion is introduced. Verify the installed version, served `js/app-130.mjs`
and `css/app-130.css`, access scope and mask/copy behavior afterwards.

## Verification scope

The maintainer tested the [development source](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/1cc16047495c226dde1bb3cd34141d7e99579538)
on an isolated Nextcloud installation. All installed files and the two HTTP
response bodies matched the test package. QR and link previews agreed.
Invalid and multiple codes were rejected. A real image paste and one saved
entry were confirmed. Its TOTP matched an independent calculation. The
individual create requests were not counted in that lab run.

The second tab stayed blocked until the first closed. The maintainer also
confirmed masking after a window switch and clearing the import on a real
tab change. After logout, Nextcloud redirected to login following HTTP 401.
The OTP diagnostic was not observed before the redirect. Automated tests
cover the diagnostic separately.

The release uses version-specific metadata and asset names. The lab checks
above cover the preceding development build. A production 1.2.0 to 1.3.0
upgrade has not been verified. The [previous AIO record](VALIDATION_1.2.0.md)
covers only 1.1.4 to 1.2.0.
