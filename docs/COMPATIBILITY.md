# Compatibility and supported scope

## Current published version 1.3.0

Use Nextcloud 35, PHP 8.3–8.5 and stable Passwords 2026.11.20–2026.11.29. The installer tools require Passwords 2026.11.20. See [1.3.0 compatibility](RELEASE_1.3.0.md#compatibility-and-upgrade).

The [single-tab guard](USER_GUIDE.md#one-active-otp-tab) requires HTTPS and access to the browser's Web Locks API. A missing or restricted API prevents vault startup. Close tabs running the earlier build before testing an upgrade, since those pages do not request the reservation.

The [1.2.0 → 1.3.0 upgrade](VALIDATION_1.3.0.md) passed on one production
AIO installation with Nextcloud **35.0.4.3**, PHP CLI **8.4.29** and
Passwords **2026.11.20**. The maintainer used the compiled TAR.GZ and
preserved all-user access. Restricted groups, the ZIP first-install tool
and a production rollback require separate verification.

## Unpublished release candidate 1.3.1

The five-minute local inactivity cap uses existing Passwords settings and the
existing lock flow. The Store preparation changes use the upstream settings/get
operation and promote existing locked Nextcloud libraries to direct dependencies.
The app follows the effective Nextcloud language. Database and mobile formats remain unchanged. Nextcloud remains at 35. The candidate adds stable Passwords 2026.12.20–29 alongside 2026.11.20–29. Installers accept only the two reviewed .20 builds. See [December validation](VALIDATION_PASSWORDS_2026_12.md). See [next-release verification](RELEASE_1.3.1_PREPARATION.md).

The design target is at least 500 users. Capacity at that scale remains to be
verified under representative account counts and concurrency. The published AIO
acceptance records reflect individual installations.

## Technology review and Nextcloud 36 follow-up (2026-12-31)

The [Vue migration](NEXTCLOUD_VUE_MIGRATION.md) was implemented on 2026-11-19.
Published 1.3.0, main and candidate 1.3.1 use Vue 3.5.47,
@nextcloud/vue 9.15.0, Vite 8.4.2 and @vitejs/plugin-vue 6.1.1; no Vue 2
installation is present in the reviewed lockfiles. No further Vue migration
is required.

The current manifest and AIO installer limit PHP to 8.3–8.5. CI exercises
PHP 8.5 contracts. PHP 8.6 is untested and outside supported scope.
The [Nextcloud 35 requirements](https://docs.nextcloud.com/server/35/admin_manual/installation/system_requirements.html)
and actual [35.0.4 version check](https://github.com/nextcloud/server/blob/v35.0.4/lib/versioncheck.php#L16-L22)
exclude PHP 8.6. Defer the PHP 8.6 review to stable Nextcloud 36,
together with S01 ([#1](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1)).
Track PHP compatibility independently in [#61](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/61).
Confirm upstream support, review changes, extend tests and verify real
PostgreSQL/Redis integration before expanding the declared range.

## Previous published version 1.2.0

The app targets Nextcloud 35 and PHP 8.3–8.5. See [the release notes](RELEASE_1.2.0.md) for verification scope and outstanding checks.

The [manual 1.1.4 → 1.2.0 production AIO upgrade](VALIDATION_1.2.0.md)
passed on one installation with Nextcloud **35.0.3.2** and Passwords
**2026.11.20**. This covered the TAR.GZ and all-user activation. AIO
first-install tooling, restricted-group upgrades and production rollback
require separate verification.

Version 1.2.0 uses Vue 3.5.47, @nextcloud/vue 9.15.0 and passwords-client 1.0.0-beta.6167. Vite 8.4.2 compiles the frontend. These changes leave the published 1.1.4 packages unchanged.

The request-time guard accepts matching stable Passwords **2026.11.20–2026.11.29**
manifests when the required private methods are available. Passwords is still
required for every new OTP vault session. See [dependency lifecycle](DEPENDENCY_LIFECYCLE.md)
for historical and current behavior. Both Node.js 22.12+ within 22.x and 24.x
can build the packages. The install tools still require the exact
reviewed Passwords build **2026.11.20**. See [release verification](RELEASE_1.2.0.md#verification-scope).

## Previous published version 1.1.4

See the [1.1.4 release compatibility table](https://github.com/RamonP12/nextcloud-passwords-otp-extension/blob/v1.1.4/docs/RELEASE_1.1.4.md#compatibility-and-upgrade) and [version-specific verification](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.1.4).

The [production AIO acceptance](VALIDATION_1.1.4.md) covers one manual
1.1.3 → 1.1.4 upgrade with Nextcloud **35.0.3.2**, PHP **8.4.28**,
PostgreSQL, Redis locking and Passwords **2026.11.20**.

## Historical published version 1.1.3

[The 1.1.3 release](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.1.3) adds the display name, shield icon and direct clipboard action. See [1.1.3 verification](VALIDATION_1.1.3.md) for checks tied to the published release.

Version 1.1.2 enforces the Passwords dependency and adds an installable TAR alongside the installer ZIP. The [1.1.2 verification record](VALIDATION_1.1.2.md) records the evidence for that version. The [dependency lifecycle](DEPENDENCY_LIFECYCLE.md) documents installation registration, activation, automatic disabling and the limits of event/cron timing. Historical 1.0.0 and 1.1.0 results are not new lifecycle acceptance.

| Component | 1.1.3 target or declaration | Evidence boundary |
| --- | --- | --- |
| Nextcloud | Major 35, as restricted by app metadata | Nextcloud 35.0.2 upgrade evidence includes MariaDB, SQLite and PostgreSQL. A 35.0.3 fresh install passed on PostgreSQL/Redis. |
| Nextcloud Passwords | **Exactly 2026.11.20**, installed and enabled; installed and on-disk versions must agree | Other versions fail closed until reviewed; internal PHP interfaces remain unsupported upstream coupling |
| PHP | Metadata permits 8.3–8.5 | A contract test does not establish every permitted PHP/server combination |
| Browser | Modern browser with ES modules, WebCrypto and clipboard support | Compiled browser checks use a synthetic shell/API; real-server and other-browser evidence is separate |
| Frontend | Vue 3.5.45 and @nextcloud/vue 9.14.1 | Dependencies pinned in the lockfile; no runtime CDN |
| Build host | Node.js 24.x for rebuilding the v1.1.3 package | The tag declares Node 22 support, but its packaging step can fail on missing optional dependency notices. Installed Nextcloud needs only the compiled assets and PHP. |
| Database | No own OTP tables; a framework migration checks the install prerequisite and a scheduled job checks dependency state | Migration/job bookkeeping uses Nextcloud facilities; rollback and the underlying database need environment-specific acceptance |
| Installation | Version-matched unsigned TAR and ZIP for manual distribution and version-specific tools | One manual AIO 0.7.3 → 1.1.3 replacement passed. Full-stack AIO first-install tooling, production rollback and signed App Store installation remain open. |

The maintainer upgraded the existing **Nextcloud 35.0.2.2 / PHP 8.5.12 / MariaDB /
Passwords 2026.11.20** fixture from 1.1.2 to 1.1.3. A separate **Nextcloud 35.0.2 /
PHP 8.4.27 / SQLite** fixture passed upgrade and rollback. Isolated PostgreSQL/Redis
tests and the manual production AIO result are recorded in [1.1.3 verification](VALIDATION_1.1.3.md).
The [1.1.2 localhost
record](LOCAL_ACCEPTANCE_v1.1.2_2026-11-19.md) covers the earlier live dependency
disable/re-enable checks. Live tests for missing or incompatible Passwords,
eventless removal and per-user **Passwords** group isolation remain open.

**Newer Nextcloud or Passwords versions are not automatically supported.** In particular, changes to `ApiTokenHelper`, `EnvironmentService`, session behavior or encryption formats require another compatibility review.

## Historical published v1.0.0 evidence

| Component | Recorded evidence | Boundary |
| --- | --- | --- |
| Nextcloud | 35.0.2 / internal 35.0.2.2 | One version family |
| Passwords | 2026.11.20 | Exact upstream integration used at the time |
| PHP | 8.4.27 in an earlier AIO pilot; 8.5.12 in recorded synthetic contracts | These are distinct test contexts |
| Database | MariaDB for the exact public-ZIP localhost acceptance; PostgreSQL only for an earlier internal pilot | The public v1.0.0 ZIP was not accepted on AIO/PostgreSQL by that evidence |
| Browsers | Recorded real localhost Chrome/Firefox functional checks and synthetic Chromium tests | Not exhaustive browser/mobile or accessibility certification |

On **2026-11-11**, the exact public v1.0.0 ZIP passed first app installation into an existing disposable localhost Nextcloud/MariaDB fixture: **10/10 blocks and 49/49 checks**, including group denial, CSE and release-file integrity. The historical ZIP, hashes and source tag are unchanged. See [local acceptance](LOCAL_ACCEPTANCE_v1.0.0_2026-11-11.md), [release integrity/mutability](RELEASE_INTEGRITY_v1.0.0.md) and [historical validation](VALIDATION.md).

## Product and distribution boundaries

The app reads valid personal/shared **TOTP** fields and creates new Passwords entries. Existing entries are edited and shared through the original Passwords app. HOTP is not supported.

The AIO installer refuses existing OTP deployments. The current source builds **1.3.1** packages. For published versions, use the exact tagged tooling. See [Installation](INSTALLATION.md).

The GitHub release includes a compiled unsigned TAR. App Store signing and an automatic Store update channel remain open. See [App Store packaging](APPSTORE_PACKAGING.md). Declaring and enforcing a Passwords dependency does not make private Passwords integration classes public Nextcloud APIs.

Published 1.1.3 uses German. The [language support in 1.1.4, 1.2.0 and 1.3.0](LOCALIZATION.md) covers German and English selected by browser preference, with separate Nextcloud shell language settings. Responsive layouts and automated checks improve coverage, but native browser zoom, assistive-technology behavior and complete WCAG conformance require separate evidence.
