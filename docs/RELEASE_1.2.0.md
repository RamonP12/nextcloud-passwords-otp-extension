# Passwords OTP Generator 1.2.0

[Published on 2026-12-16](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.2.0) from [8201bcb](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/8201bcbc82218203b9221ccfdb181f973dd03f0a). Download the compiled TAR or ZIP and its matching SHA-256 file from the release.

After publication, the maintainer confirmed the [1.1.4 → 1.2.0 upgrade on one production AIO installation](VALIDATION_1.2.0.md) on the same day. The tag and release files are unchanged.

## Changes since 1.1.4

- Codes start masked. Click the dots to copy the code directly, or reveal
  one account at a time. Losing focus or starting a new code period hides it.
- **Lock vault** clears codes, local keys and unsaved inputs in this tab.
  Nextcloud stays signed in. If you locked during a save, check Passwords
  for the entry before trying again.
- **Refresh accounts** checks sharing changes on demand. A visible vault
  checks every minute and refreshes on return after at least 30 seconds in
  the background. Copying pauses during the check. A failed check locks
  the vault. A revocation takes effect when Passwords stops returning the
  entry. Replace a previously disclosed secret at the service if needed.
- New keys below 80 bits remain blocked. A key of 80–127 bits now needs
  explicit confirmation. At 128–159 bits the form recommends 160 bits.
  Existing supported entries remain readable.
- Updated dependencies and build tools, fixed delayed dialog focus and
  improved small-icon rendering in Firefox. See the [changelog](../CHANGELOG.md)
  and [user guide](USER_GUIDE.md).

## Compatibility and upgrade

The package targets Nextcloud 35 and PHP 8.3–8.5. Runtime checks require
a compatible, enabled Passwords build in the stable 2026.11.20–2026.11.29
range. The installer tools require 2026.11.20. The
[Passwords WebUI token scope](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1)
remains unchanged.

Upgrading from 1.1.4 introduces no OTP schema or record conversion.
Preserve the existing activation scope and a recoverable backup. The
[app-only AIO procedure](VALIDATION_1.2.0.md#app-only-upgrade-procedure)
uses the compiled TAR.GZ. The AIO Python installer is for first installs only.
The localhost fixture tool now recognises the 1.1.4 assets and migration hooks.

For an isolated installation check, use the compiled
`passwords_otp-1.2.0.tar.gz` with its single `passwords_otp/` root.
The matching `passwords_otp-1.2.0.zip` is for the scoped installer tools.
Verify each SHA-256 file and match `BUILD.json` to the exact source commit.
Confirm the original group access, version 1.2.0 and the served
`js/app-120.mjs` and `css/app-120.css`. The unsigned packages carry
`production_approved=false`. [App Store signing](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/14)
remains separate.

## Verification scope

The [final CI run](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/49885430111) passed all three jobs. It verified two independent builds, the npm audit, the test suites and the synthetic Chromium checks. A separate local Firefox run passed the same 53 browser cases. The [publication job](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/49886456590) checked all five file digests before publishing. An [anonymous download check](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/49886748987) verified the public files again.

| Release file | SHA-256 |
| --- | --- |
| `passwords_otp-1.2.0.tar.gz` | `706b90d606145ca6b7a45f6309b67781459985e4e4c0af30d6af8cc28482cf2a` |
| `passwords_otp-1.2.0.zip` | `dfc049139603ecd69cb4f3cc62c573c86364f19b01f11f9aafab7bec8ff48f5a` |
| `BUILD.json` | `67d236d32a48536d155e38afd2f20b1f6c30d0d0325d08185d1ced30a899b093` |

### Published package on AIO

On Nextcloud 35.0.3.2 with Passwords 2026.11.20, the maintainer verified
the TAR.GZ, all 16 payload files and both assets served over HTTPS.
The [six browser checks](VALIDATION_1.2.0.md#browser-checks) and cleanup
passed. The [acceptance limits](VALIDATION_1.2.0.md#scope-of-acceptance)
include outstanding first-install and rollback checks.

### Earlier lab checks

The operator reported four focused checks on the
[development checkout](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/419416397c99ff60cbc8cb3f6084522d20fea927).
The lab used that checkout directly. These four checks were separate from
the production upgrade.

| Check | Reported result |
| --- | --- |
| Visible vault after revocation | Passwords stopped returning the entry after 278 seconds. OTP removed it after 295 seconds. Search and copy no longer exposed it. |
| Manual lock during entry | The dialog and inputs cleared without a write. |
| Short-key confirmation | Chromium and Firefox rejected unconfirmed 80- and 120-bit keys. Confirmation created a single valid record with and without client-side encryption. |
| Masked copy and concealment | The copied code matched an independent reference. Rollover, filtering, opening the dialog and refreshing restored masking. |

Real focus and background-tab behaviour and cross-tab logout remain
incompletely verified. The automated browser suite uses simulated server responses.

### Finding F · early session lock

Several lab runs displayed the invalid Nextcloud session message shortly after
login. Four retained observations occurred after 16.7–20.6 seconds. The
message also covers cases where session verification cannot complete.
No failing response or network error was captured at the time of the lock.
The cause remains open. The vault continued to fail closed.

If the message appears, reload and authenticate as prompted. If it recurs,
record the timing and HTTP status or transport error of the session check
without credentials, request bodies, cookies or session identifiers.
