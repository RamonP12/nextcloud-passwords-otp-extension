# Passwords OTP Generator 1.3.0

[Published on 2026-12-21](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.3.0) from [fabeadc](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/fabeadce116b2ed90f1935cc0c68a1b15fdc2be1). Download the compiled archive, its matching checksum and `BUILD.json` from the release.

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
Follow the [manual AIO upgrade checklist](INSTALLATION.md#manual-aio-upgrade).
Move temporary files out of the web root immediately after the swap and
check core integrity before testing the app.
The AIO Python installer is for first installs only. No OTP schema or record
conversion is introduced. Verify the installed version, served `js/app-130.mjs`
and `css/app-130.css`, access scope and mask/copy behavior afterwards.

## Verification scope

### Production AIO upgrade

On 2026-12-21 the maintainer [confirmed the 1.2.0 → 1.3.0 upgrade](VALIDATION_1.3.0.md)
on one Nextcloud 35.0.4 installation. All 21 browser checks passed. Moving
the staging directory out of the web root [cleared the core integrity warning](VALIDATION_1.3.0.md#core-integrity-incident).
The final scan after cleanup found no errors.

### Build and downloads

The [final build](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/50686318746) passed 329 JavaScript tests, 21 pinned client tests, 106 Python tests, 134 PHP assertions with framework doubles and 82 Chromium checks against a synthetic HTTPS API. Two clean builds of the release commit produced identical packages.

The [publication job](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/50746935695) verified the five file digests before publishing. A [separate download check](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/50747046209) retrieved all five files without authentication. The extracted TAR.GZ and ZIP contents matched byte for byte. All 16 payload hashes agreed with the attached manifest.

| File | SHA-256 |
| --- | --- |
| `BUILD.json` | `398168f2471ab8145e8ba0721af2739e7c1f1a0b09f216c40a5cc4ee04e270d5` |
| `passwords_otp-1.3.0.tar.gz` | `efabe70e3d195695be87a9d22a50c851de2fd144613d3537fc76b78bf691b429` |
| `passwords_otp-1.3.0.tar.gz.sha256` | `2568f80a4812b09d6d681185341aba9865bf20aec9c5f50c9491b70447cc62a5` |
| `passwords_otp-1.3.0.zip` | `8ba981f62d8b17ca12b16bb513209e1fa590b2ec357aab972b8f7727da54be99` |
| `passwords_otp-1.3.0.zip.sha256` | `15bb1ae5baa5bc5677acd2b66e33843be6b4626712f054227c3a2e8329498c08` |

### Isolated Nextcloud lab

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

The lab checks used the preceding development build. On the production
installation the maintainer stopped at import preview and cancellation.
The [previous AIO record](VALIDATION_1.2.0.md) covers 1.1.4 to 1.2.0.
