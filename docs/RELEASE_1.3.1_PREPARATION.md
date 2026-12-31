# 1.3.1 development and release preparation

## Scope

Review the [November to December compatibility checks](VALIDATION_PASSWORDS_2026_12.md) before packaging or deploying.

The unpublished candidate is **1.3.1**, with `app-131` assets.
The latest published version remains [1.3.0](RELEASE_1.3.0.md). Preparation
does not publish, sign, install or certify a new release. Keep the reference
installation on its existing version until the selected release is verified
and the deployment is separately authorized.

The app is a general multi-user Nextcloud companion with a design target of
at least 500 users. The small production reference installation is for
verification, and is not a capacity limit or evidence of a 500-user load test.

## Security review decisions

| Finding | Decision for the next release |
| --- | --- |
| S01 - upstream WebUI token scope | [#1](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1) remains open. Revisit after stable Nextcloud 36. |
| S02 - shared vault | Accepted residual risk. Preserve Passwords storage, original sharing and compatible mobile clients. |
| S03 - short keys | Accepted compatibility risk. Optional existing-entry warning [#46](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/46) remains separate. |
| S04 - remote session closure | Implement [#48](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/48) with a five-minute local inactivity cap, retaining stricter upstream settings and immediate local locking. Remote close remains best effort. |
| S05-S10 | Existing safeguards and residual-risk descriptions remain. No new risk-acceptance decision or feature in this preparation. |

See [Security review](SECURITY_REVIEW.md) for the rationale and upstream source
inspection. No new API calls, upstream interface, dependency, persisted data,
or new database migration is required for the inactivity change.

## Nextcloud 36 follow-up

PHP 8.6 compatibility is deferred until stable Nextcloud 36, coordinated
with S01; see [#61](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/61) and
[compatibility review](COMPATIBILITY.md#technology-review-and-nextcloud-36-follow-up-2026-12-31).
Vue 3 migration is already complete. No PHP-range change in 1.3.1.

## Dependency maintenance

The preparation audit reported [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)
against minimatch 11.0.13 through WebDAV. Update the existing scoped override
to 11.0.25, and its required transitive versions, brace-expansion 5.1.6 and
@isaacs/nonrecursive-glob-match 1.1.14. That audit update left direct dependencies unchanged. Subsequent AS01/AS06 work pins three existing transitive packages directly. The locked dependency audit after this update
reported zero vulnerabilities on 2026-12-30. Repeat on the final release
commit because advisories can change.

## Verification before publication

| Gate | Evidence required |
| --- | --- |
| Development logic | Unit coverage for shorter/invalid/missing/long durations, all keepalive modes, exact deadline, automatic refreshes, request-only activity, suspended tabs and failed close. |
| Compiled frontend | Existing synthetic Chromium suite plus five-minute idle regressions for default and always-keepalive modes and the existing shorter-duration test. |
| Build and security | Full clean-source CI and package/lockfile audit, matching runtime inventory, PHP and dependency contracts, and deterministic candidate archives. |
| Live integration | Existing [disposable Nextcloud acceptance](../tests/integration/README.md) and its additional S04 real-clock check. Record results and limits separately. |
| Final version | On the final release source revision, align version metadata, asset basenames, packaging scripts/tests and documentation. Run fresh verification and bind the ZIP, TAR.GZ and manifest to that revision. |
| Publication | Release notes and digests for the final version, with signing status and verification scope. Preserve historical release tags and assets. |
| AIO upgrade | After publication, record actual authorized upgrade with version-specific hashes, core integrity scans, activation scope and functional acceptance. Keep private backups outside the web root. |

See [candidate evidence](VALIDATION_PASSWORDS_2026_12.md). No signing certificate or
production approval is claimed here. See [release coordination](DEVELOPMENT.md#release-coordination)
and [manual AIO upgrade](INSTALLATION.md#manual-aio-upgrade).

## Scalability

No new polling, storage or server-side state is introduced by S04. The current
list refreshes and session checks remain per active vault. Future representative
load tests should exercise a mix of personal and shared entries, peak active
sessions, synchronized refreshes, database queries, PHP utilization and latency.
Report tested user and account counts rather than infer capacity from the pilot.

## App Store preparation (separate workstream)

The [2026-12-30 Store conformity review](APPSTORE_CONFORMITY_REVIEW_2026-12-30.md) records AS01–AS09 and P01–P11, including the measured quadratic client-side presentation issue (#54). Public Store readiness and signing remain tracked under #14 with #51–#56. [Implementation notes](APPSTORE_PROGRESS.md) track the subsequent AS01–AS06 work, measured results and remaining gates. For live acceptance, check the two named settings reads, CSE and non-CSE creation and readback, shorter idle policies and both forced languages. The S01–S04 decisions above remain unchanged. No developer contact or Store publication is authorized here.
