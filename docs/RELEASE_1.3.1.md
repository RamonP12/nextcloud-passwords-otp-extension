# Passwords OTP Generator 1.3.1 – unpublished candidate

## Changes since 1.3.0

- Support Passwords 2026.12.20–29 alongside 2026.11.20–29. Review remains
  mandatory for new monthly lines. Keep the existing vault, mobile OTP
  field format and sharing permissions.
- Lock the local vault after at most five minutes of inactivity. Shorter
  Passwords policies still apply. Automatic refreshes do not reset this
  deadline. The upstream close request is best effort.
- Follow the effective Nextcloud language. See [the changelog](../CHANGELOG.md)
  for dependency, settings and Store preparation changes.

## Deployment

Use Nextcloud 35, PHP 8.3–8.5, HTTPS and a Web Locks capable browser.
See [the dependency validation](VALIDATION_PASSWORDS_2026_12.md) and
[manual AIO upgrade](INSTALLATION.md#manual-aio-upgrade). The AIO
first-install script does not upgrade an existing OTP app.

Close old tabs, verify a restorable backup and capture current enablement
and group scope. Install OTP 1.3.1 on Passwords 2026.11.20 first.
Check activation, unlock, copy and lock before proceeding to 2026.12.20.
Repeat these checks after the second upgrade and include a shared entry,
a CSE account and the Nextcloud integrity and schema checks. Stop on any
mismatch. OTP 1.3.0 cannot be used as a standalone rollback on December.

## Distribution and evidence

The manual package is `passwords_otp-1.3.1.tar.gz`. The transactional
installer uses `passwords_otp-1.3.1.zip`. Both contain compiled assets.
Require a matching BUILD.json, SHA-256 checksums and reviewed source
revision. Do not install GitHub source archives. See [PR #60](https://github.com/RamonP12/nextcloud-passwords-otp-extension/pull/60)
for the exact verification artifact and test results. Rebuild and reverify
if the release commit changes. Packages are unsigned for Nextcloud.
Publication, signing, production deployment and capacity certification
are outside this test record.
