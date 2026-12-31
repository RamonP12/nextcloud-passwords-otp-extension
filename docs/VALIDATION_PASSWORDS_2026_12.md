# Passwords December compatibility – OTP 1.3.1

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

## Release candidate verification on 2026-12-31

The [1.3.1 code](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/7ec6379c46d38c15cffca5ee96b78b0109e4e7a7)
uses the final asset names and build markers. The local test package was
built from the identical Git tree. See [PR #60](https://github.com/RamonP12/nextcloud-passwords-otp-extension/pull/60)
for the final CI artifact, integration results and follow-up observations.
The manifest binds each archive to its own build revision.

- Local checks passed with 339 JavaScript and 21 pinned-client tests,
  111 Python tests, 114 + 29 + 2 PHP assertions, 20 core lifecycle cases
  and 86 Chromium cases. The lockfile audit found no known vulnerabilities.
- Isolated HTTPS, Nextcloud 35.0.4.3, PHP 8.4.27, PostgreSQL 17.12,
  Redis 8.0.2 for locking and distributed cache, synthetic data only.
  A group-restricted installation passed all six November core integration
  cases. Upgrade to December retained OTP 1.3.1 and passed db:schema:check.
- **Separate all-user upgrade passed.** Start with the published 1.3.0
  TAR.GZ (SHA-256 `efabe70e3d195695be87a9d22a50c851de2fd144613d3537fc76b78bf691b429`)
  and November. Upgrade OTP to 1.3.1, then Passwords to December, using
  occ upgrade after each file exchange. At all three stages the same record
  passed independent TOTP and native clipboard checks, manual session close
  returned HTTP 200, enablement remained global and the schema matched.
- A first password creation on November with PostgreSQL database locking
  failed in upstream SSE key initialization (SQLSTATE 22001, lock key
  longer than 64 characters). Redis locking resolved it. A fresh December
  installation with database locking passed this same first-write scenario.
  The upstream lock name is shorter in December.
- With a 60-second upstream limit, local lock occurred after 60.1 seconds.
  Close returned 412, so remote closure is unconfirmed. A frozen tab resumed
  locked at 63.1 seconds with a session-check timeout message. The protected
  list was absent. Never infer guaranteed remote revocation from local lock.
- The live runner's five-second UI assertion timed out twice during December
  startup with concurrent tests. The diagnostic rerun allows Playwright
  assertions 25 seconds. Application deadlines remain unchanged. The
  rerun passed all six December cases, yielding 12/12 on PostgreSQL/Redis
  for both upstream versions combined.
- No production data, AIO orchestration, external proxy, mobile-device,
  500-user load, native zoom or full visual matrix acceptance is implied.

### Additional test results and distribution status

- December's native editor saved the renamed November OTP entry and OTP
  still produced the expected TOTP and copied it. Upstream share withdrawal
  followed by share synchronization removed the shared record from OTP;
  the personal entry remained usable.
- On a separate local PostgreSQL fixture without Redis, the final 1.3.1
  package locked at 299.5 seconds with a 600-second upstream lifetime,
  always-keepalive configured and four observed automatic list refreshes.
  Reopening and copying passed; manual close returned HTTP 200. The
  automatic remote close was not observed in this trace.
- Two local builds reproduced the candidate archives and runtime file
  hashes. [GitHub Actions run 53050360045](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/53050360045)
  passed planning, JS/client/PHP contracts and Chromium; reproducible
  packaging failed before the build because the downloaded pinned zlib
  1.4 archive failed its expected SHA-256 check. Historical 1.1.4 package
  reproduction and artifact upload were skipped. Keep the checksum guard.
  Do not treat the local checks as successful final CI or a published
  release. Recheck the package gate on the final revision before deployment.
- As of this review the latest published OTP release remains v1.3.0.
  PR #60 is an unmerged draft. Last confirmed production versions are
  OTP 1.3.0 and Passwords 2026.11.20. No production upgrade is recorded.

## Earlier 1.3.1-dev evidence

- Local regression checks passed. 339 JS tests, 21 pinned-client tests,
  111 Python tests, PHP contracts, 20 Nextcloud core lifecycle cases and
  86 Chromium browser cases. npm audit reported zero known vulnerabilities.
- Disposable HTTPS fixture with Nextcloud 35.0.4 (35.0.4.3), PHP 8.4.27,
  SQLite, Chromium and synthetic records. Run
  [the integration suite](../tests/integration/README.md) with
  `--core-only`, shared, outsider and CSE accounts. Retain the database
  and OTP installation across the upstream upgrade.
- November and December each passed all six integration cases, including incorrect and correct
  master passwords, encrypted creation, read-only sharing and expiry.
  Nextcloud upgraded Passwords to 2026.12.20 with OTP still enabled.
  SQLite reported missing indexes on job_classes_registry and federated_invites.
  Check the target schema separately before production rollout.
- The development build also passed both six-case suites on PostgreSQL with Redis. This does not certify AIO, mobile apps, all browsers,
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
