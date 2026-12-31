# Passwords OTP Generator – unofficial companion for Nextcloud Passwords

[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue.svg)](LICENSE)
[![Release: v1.3.0](https://img.shields.io/badge/release-v1.3.0-blue.svg)](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.3.0)

An **independent, unofficial Nextcloud app** that displays time-based one-time password (TOTP) codes from [Nextcloud Passwords](https://apps.nextcloud.com/apps/passwords). It provides a focused interface without modifying the original Passwords application.

**Latest published release: 1.3.0.** This version adds local [QR image](docs/USER_GUIDE.md#import-a-qr-code) and [TOTP link](docs/USER_GUIDE.md#import-a-totp-link) import, [one active OTP tab](docs/USER_GUIDE.md#one-active-otp-tab) and [session diagnostics](docs/USER_GUIDE.md#understand-a-session-check-failure). Use HTTPS and a browser with Web Locks. See the [1.3.0 changes and upgrade notes](docs/RELEASE_1.3.0.md).

The unpublished candidate uses **1.3.1**. See [release notes](docs/RELEASE_1.3.1.md). The [next-release preparation](docs/RELEASE_1.3.1_PREPARATION.md) covers the five-minute local inactivity limit and verification gates. See the [changelog](CHANGELOG.md) for earlier versions.

The app is designed for general multi-user Nextcloud deployments, with a design target of at least 500 users. The current production reference is a small pilot installation. Capacity at that scale has not yet been established by load tests.

Use the version-matched **tar.gz**, checksum and build manifest from [GitHub Releases](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases). The ZIP is also provided for the existing transactional localhost installer. The published **v1.0.0** archive, tag and historical acceptance records remain unchanged. The unsigned packages are for manual distribution. Store publication is tracked in #14. [App Store packaging](docs/APPSTORE_PACKAGING.md) separates archive compatibility from certificate signing and publication. The [Store conformity review](docs/APPSTORE_CONFORMITY_REVIEW_2026-12-30.md) records outstanding release criteria and upstream questions; no Store approval is claimed.

## Vue migration

Version 1.3.0 uses **Vue 3.5.47** and **Nextcloud Vue 9.15.0** for the application layout, forms, dialogs, buttons and status messages. The existing Passwords authentication, encryption, OTP parsing, WebCrypto calculation and create-once API policy remain separate from the Vue presentation layer.

The migration includes a Vite build, local regression tests against the compiled application, and strict package and license checks. Read the [1.1.3 release and verification record](docs/VALIDATION_1.1.3.md), the [1.1.2 verification record](docs/VALIDATION_1.1.2.md), [historical 1.1.1 verification and local acceptance record](docs/VALIDATION_VUE_1.1.1.md), [migration implementation report](docs/NEXTCLOUD_VUE_MIGRATION.md) and [historical 1.1.0 candidate validation](docs/VALIDATION_VUE_1.1.0.md) for the exact scope of each result. GitHub Actions runs on pushes to `main`, pull requests targeting `main` and manual dispatch. See the [development verification record](docs/DEVELOPMENT.md#verification-on-2026-11-20) for the restored workflow and its results.

## Features

- View TOTP codes from your own and Passwords-shared entries. Click the code field or use the separate copy button.
- In **1.3.0**, [copy a masked code or reveal one account](docs/USER_GUIDE.md#view-and-copy-codes), [lock the vault](docs/USER_GUIDE.md#lock-the-vault) from the toolbar or dialog, and review [key-length warnings](docs/USER_GUIDE.md#create-a-new-otp-entry) before saving a new entry.
- In **1.3.0**, [refresh shared accounts](docs/USER_GUIDE.md#refresh-shared-accounts) automatically or on demand without reloading the page.
- Search OTP accounts without losing the underlying entries or restarting authentication checks.
- Generate codes locally with WebCrypto (RFC 6238; supported existing SHA-1, SHA-256 and SHA-512 configurations).
- Create **new** Passwords entries with an Android-compatible TOTP custom field; manage sharing and later edits in the original Passwords app.
- Complete compatible Passwords CSE master-passphrase and secondary-factor challenges.
- Recheck the Nextcloud login before new code windows, on focus and when returning to the page; reject expired or near-expiry clipboard copies.
- Lock the vault locally after inactivity according to Passwords settings. In the unreleased 1.3.1 development build, a five-minute maximum applies even when Passwords permits always keep alive.
- Use Nextcloud component styling, keyboard-accessible controls, distinct status messages and responsive layouts.

The [localized interface](docs/LOCALIZATION.md) follows Nextcloud in 1.3.1 (German or English, English fallback). Published 1.3.0 uses browser preferences. The [user guide](docs/USER_GUIDE.md) describes both copy controls and the display name used by each version.

## Compatibility and verification

| Scope | Status |
| --- | --- |
| App metadata | Nextcloud 35; PHP 8.3–8.5 |
| Unreleased 1.3.1 | [December compatibility and upgrade order](docs/VALIDATION_PASSWORDS_2026_12.md). Update OTP first. |
| Passwords integration | 1.1.4, 1.2.0 and 1.3.0 accept 2026.11.20 through 2026.11.29 with runtime checks. Installer tooling requires the reviewed build 2026.11.20. |
| Version 1.3.0 | [Build and public downloads verified](docs/RELEASE_1.3.0.md#verification-scope). [One production AIO upgrade from 1.2.0](docs/VALIDATION_1.3.0.md) passed all 21 browser checks and the final core integrity check. |
| Version 1.2.0 | [Final build and public downloads verified](docs/RELEASE_1.2.0.md#verification-scope). The [1.1.4 → 1.2.0 upgrade](docs/VALIDATION_1.2.0.md) passed on one production AIO installation with Nextcloud 35.0.3.2 and Passwords 2026.11.20. |
| Version 1.1.4 | [Localhost acceptance and automated checks](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.1.4) and the [production AIO upgrade](docs/VALIDATION_1.1.4.md#maintainer-confirmed-production-aio-upgrade-2026-11-20) passed. |
| Version 1.1.3 | [Published release and verification on MariaDB, SQLite and PostgreSQL with Redis](docs/VALIDATION_1.1.3.md) |
| Version 1.1.2 | [Maintainer-confirmed localhost upgrade and normal dependency lifecycle](docs/LOCAL_ACCEPTANCE_v1.1.2_2026-11-19.md) passed on one Nextcloud/MariaDB fixture; fresh install/removal, group separation and production AIO remain untested |
| Vue localhost acceptance | Maintainer confirmed all five manual checks on candidate 1.1.0: independent TOTP reference, clipboard, search, persistence and logout invalidation |
| Published v1.0.0 | Exact ZIP passed the recorded 2026-11-11 localhost/Nextcloud/MariaDB acceptance: 10/10 blocks, 49/49 checks |
| AIO limits | Full-stack verification of the ZIP first-install tool and production rollback remain open. |

The earlier v1.0.0 results are historical evidence, not test results for the Vue migration. See [compatibility](docs/COMPATIBILITY.md), [v1.0.0 local acceptance](docs/LOCAL_ACCEPTANCE_v1.0.0_2026-11-11.md), [historical validation](docs/VALIDATION.md) and the [v1.0.0 release integrity/mutability record](docs/RELEASE_INTEGRITY_v1.0.0.md).

## Installation

Start with [package selection and checksums](docs/INSTALLATION.md). The dependency migration checks prerequisites and adds no OTP data tables.

- **Upgrading OTP 1.2.0** — use the compiled TAR.GZ and follow the [manual AIO upgrade checklist](docs/INSTALLATION.md#manual-aio-upgrade). Close existing OTP tabs before switching versions.
- **First installation on an AIO test instance** — use the ZIP and [`v1.3.0` tagged scripts](https://github.com/RamonP12/nextcloud-passwords-otp-extension/tree/v1.3.0) together. The [AIO first-install tool](docs/AIO_MANUAL_INSTALL.md) refuses existing OTP installations.

The Nextcloud server needs the compiled application assets and PHP files; **Node.js and npm are build-time tools**, not production server requirements.

## Security boundaries

- No HOTP counters, editing or deletion of existing Passwords entries in this interface.
- The upstream Passwords WebUI token has broader server-side privileges than this app's exposed operations. The client allowlist does not reduce those privileges.
- Storing passwords and TOTP seeds in one vault does not provide an independent second factor against compromise of that vault.
- Browser extensions, compromised same-origin scripts and clipboard history remain relevant attack surfaces.
- Tab closure clears local state, but immediate server-side Passwords-session revocation is best effort.

Read [Security boundaries](docs/SECURITY_REVIEW.md) before enabling the app. The Vue migration does not resolve the architectural token-scope issue [#1](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1).

## Development

The [weekly npm audit](docs/DEVELOPMENT.md#weekly-npm-audit) checks the lockfile on `main` for newly reported vulnerabilities even when there are no commits.

Use **Node.js 22.12+ within 22.x, or 24.x**, npm, Python 3.10+, PHP, and Chromium with Python Playwright for browser checks. A typical local sequence is:

```sh
npm ci
npm test
npm run test:client
python3 -m unittest discover -s tests/python -v
npm run test:php
npm audit --audit-level=low
npm run build
npm run test:browser
```

Package a **clean, committed checkout** with `python3 scripts/release.py .build/package`. To rebuild a tag with a fixed toolchain, see the [digest-pinned Docker build](docs/DEVELOPMENT.md#reproduce-release-archive-bytes-with-docker). The ZIP and TAR contain the same verified runtime payload, exact source commit and file hashes. No signing key or development fixture is packaged. See [Development](docs/DEVELOPMENT.md) for prerequisites and verification.

## Support, security and licenses

Report functional issues using [GitHub Issues](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues). Report vulnerabilities **privately** as described in [Security Policy](.github/SECURITY.md). Never post real passwords, OTP seeds, API tokens, cookies or unredacted network traces.

Own code: **GNU AGPL-3.0-or-later**; see [LICENSE](LICENSE). Bundled dependencies retain their own licenses; see [Third-party notices](THIRD_PARTY_NOTICES.md).

**Unofficial community project.** Not affiliated with or endorsed by Nextcloud GmbH or the original Nextcloud Passwords maintainers.
