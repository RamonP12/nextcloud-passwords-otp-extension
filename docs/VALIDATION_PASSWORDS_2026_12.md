# Passwords December compatibility – OTP 1.3.1-dev

## Scope and decision

[Upstream 2026.12.0](https://github.com/marius-wieschollek/passwords/releases/tag/2026.12.0)
reports **2026.12.20** in appinfo/info.xml. The tested upstream archive has
SHA-256 `dbfa1fa587bf4ec2fe20aa4310159377d691f4fb90c7e4f7f761682fe408e249`.
The December web editor changes warrant a round trip through Passwords itself.
Keep the OTP client pinned at beta.6167 while testing interoperability with
the upstream web app (beta.6186). The required token and environment methods
remain available. No OTP schema, permission or field format changes.

Runtime allows stable patches 20 through 29 of November and December 2026.
Only .20 in each line is an installer target. Patch boundary tests use
simulated metadata. Future monthly releases, nightly and LSR builds remain
blocked. Installed/on-disk agreement and API checks still apply.

## Verification on 2026-12-31

- Local regression checks passed. 339 JS tests, 21 pinned-client tests,
  111 Python tests, PHP contracts, 20 Nextcloud core lifecycle cases and
  86 Chromium browser cases. npm audit reported zero known vulnerabilities.
- Disposable HTTPS fixture with Nextcloud 35.0.4 (35.0.4.3), PHP 8.4.27,
  SQLite, Chromium and synthetic records. Run
  [the integration suite](../tests/integration/README.md) with
  `--core-only`, shared, outsider and CSE accounts. Retain the database
  and OTP installation across the upstream upgrade.
- November passed all six integration cases, including incorrect and correct
  master passwords, encrypted creation, read-only sharing and expiry.
  Nextcloud upgraded Passwords to 2026.12.20 with OTP still enabled.
  SQLite reported missing indexes on job_classes_registry and federated_invites.
  Check the target schema separately before production rollout.
- This fixture does not certify AIO/PostgreSQL, mobile apps, all browsers,
  a 500-user workload or any future patch. The integration run excludes
  the visual matrix. Production remains unchanged.

## Rollout after release approval

1. Verify the final package and a restorable backup of the complete installation.
   Schedule the change in the 01:00–06:00 Europe/Zurich maintenance window.
2. Close old tabs. Upgrade OTP first on Passwords 2026.11.20, the default
   installer expectation. Check group scope, unlock, a known TOTP and copy.
3. Upgrade Passwords to 2026.12.20. When running installer checks on that
   build, explicitly select `--expect-passwords 2026.12.20` for AIO.
   Repeat the checks, including shared data, master password and lock.
4. Stop on failure. Preserve the previous state if the first step fails.
   After the dependency upgrade, OTP 1.3.0 blocks December. Use a consistent
   pre-upgrade restore if recovery is necessary. Avoid a files-only downgrade.
