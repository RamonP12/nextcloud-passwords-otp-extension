# Changelog

All notable changes to the publicly maintained project are documented here. The first public source baseline is **1.0.0**; internal development candidates are not published as supported releases.

## [Unreleased] – 1.3.1-dev

- Support stable Passwords 2026.12.20–29 alongside 2026.11.20–29. Install the compatible OTP release before upgrading Passwords. See [validation and deployment order](docs/VALIDATION_PASSWORDS_2026_12.md).

- [S04 / #48](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/48): enforce a local inactivity limit of at most five minutes, including when Passwords allows always keep alive. Honour shorter valid Passwords limits and request-only activity. Automatic list refreshes and session checks never extend the local deadline. Preserve immediate secret clearing, uncertain-write handling and best-effort remote session close.
- Record the S02 shared-vault and S03 short-key compatibility decisions. Defer the S01 token-scope investigation until Nextcloud 36 is stable. The optional short-key warning for existing records remains in #46.
- Update the existing WebDAV-scoped minimatch override to 11.0.25 for [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr). Update its two transitive dependencies and the reviewed runtime inventory. Direct dependencies and original license texts remain unchanged.
- [Preparation and verification scope](docs/RELEASE_1.3.1_PREPARATION.md). The published 1.3.0 release remains unchanged.

## [1.3.0] – QR and link import, single-tab access and session checks (2026-12-21)

[Release notes and verification scope](docs/RELEASE_1.3.0.md)

- [Import one TOTP QR code](docs/USER_GUIDE.md#import-a-qr-code) from a pasted screenshot, a dropped image or the file picker. Decode PNG, JPEG and WebP locally with `qr` 0.7.2. Reuse link validation and confirmation, reject multiple detected codes and discard late results on cancellation.
- [Limit the OTP app to one active tab](docs/USER_GUIDE.md#one-active-otp-tab) per Nextcloud installation in a browser profile. Additional tabs stop before session checks or credential requests and offer an explicit retry. Browsers without Web Locks keep the vault closed.
- [Pause OTP codes when the window loses focus](docs/USER_GUIDE.md#window-and-tab-changes). Clear secret inputs when the tab becomes hidden or freezes. Check inactivity and account age before restoring masked codes on return.
- [Retry a failed Nextcloud session check](docs/USER_GUIDE.md#understand-a-session-check-failure) once after a connection failure or timeout while the tab is visible. Codes stay hidden until verification succeeds. Saving an entry still sends at most one create request.
- [Review and import a TOTP setup link](docs/USER_GUIDE.md#import-a-totp-link) locally in the new-entry dialog. Preserve the issuer, account, secret, algorithm, digits and period through encryption and readback. Require explicit review and keep the existing short-key warning.
- Separate a missing Nextcloud login, denied access and an unavailable check in the [session-status endpoint](docs/ARCHITECTURE.md#session-status-decisions). A focus change cannot override a confirmed session change or access denial for the current vault.
- [Explain a failed Nextcloud session check](docs/USER_GUIDE.md#understand-a-session-check-failure) in German or English. Show a local support line with the check stage, reason and available HTTP status. Preserve the lock and uncertain-save warning.

### Production verification

The [1.2.0 → 1.3.0 production AIO upgrade](docs/VALIDATION_1.3.0.md) passed all 21 browser checks. The [upgrade checklist](docs/INSTALLATION.md#manual-aio-upgrade) now covers removal of temporary files from the web root and verification of core integrity after the swap and cleanup.

## [1.2.0] – Vault locking, masked codes and sharing updates (2026-12-16)

[Release notes and verification scope](docs/RELEASE_1.2.0.md)

### Using the vault

- Add [manual vault locking](docs/USER_GUIDE.md#lock-the-vault) to the toolbar and the create dialog. Clear the local vault immediately, attempt to close its Passwords session and preserve the warning about an interrupted save.
- Ask for explicit confirmation when saving an [80–127 bit setup key](docs/USER_GUIDE.md#create-a-new-otp-entry). Recommend 160 bits for shorter keys and preserve existing accounts.
- Mask codes by default while keeping direct copying available. [Show one code at a time](docs/USER_GUIDE.md#view-and-copy-codes) and hide it again on focus loss, revalidation or code rollover.
- [Refresh OTP accounts](docs/USER_GUIDE.md#refresh-shared-accounts) every minute while visible, on return after 30 seconds in the background and on demand. Remove revoked entries and keys, block copying during refresh and lock the vault if access cannot be verified.

### Build and maintenance

- Record the [production AIO upgrade from 1.1.4 to 1.2.0](docs/VALIDATION_1.2.0.md) on one installation. The maintainer verified the published TAR.GZ, installed files and served assets, then confirmed all six browser checks and cleanup.
- Check the npm lockfile every Monday and on demand with a [read-only GitHub Actions workflow](docs/DEVELOPMENT.md#weekly-npm-audit).
- Update DOMPurify to 3.5.1 and scope the minimatch 11.0.13 override to WebDAV. Refresh the compatible transitive dependencies and reviewed license inventory.
- Update Vue to 3.5.47, Nextcloud Vue to 9.15.0 and passwords-client to 1.0.0-beta.6167. Retain the post-render modal guard and the existing vault and API policies.
- Use Vite 8 with Rolldown, refresh esbuild and the Vue plugin, and update the pinned GitHub Actions, Playwright and release build images. Keep the v1.1.4 archive checksums as the reproducibility reference.
- Give the shield SVG explicit dimensions so Firefox preserves the icon geometry when rasterizing it at small sizes.
- Recognize the published 1.1.4 assets and reviewed migration hooks in the isolated localhost upgrade and rollback checks.
- Add a [digest-pinned Docker build](docs/DEVELOPMENT.md#reproduce-release-archive-bytes-with-docker) and compare independent packages and the published v1.1.4 checksums in GitHub Actions.
- Prevent Nextcloud Vue's delayed focus trap from activating after the OTP dialog has unmounted. Verify that restoring a page from the back-forward cache keeps the session-ended notice and clears sensitive fields even during dialog opening.

## [1.1.4] – Session handling, localization and compatibility (2026-11-20)

### User-facing changes

- Show when the session is being checked after returning to the window. Copy the code with a fresh click once it reappears. See [copying codes](docs/USER_GUIDE.md#view-and-copy-codes).
- Announce when a tab switch clears entered passwords or OTP secrets in the creation dialog. Keep the title and username available for retry.
- Send the configured SHA-1 prefix for CSE creation. A hash length of zero sends an empty hash, and invalid settings stop creation before the write.
- Localize the fallback title for unnamed OTP accounts and align the German app description with the English scope.
- Respect the Passwords inactivity limit in the vault. Trusted app activity or user-initiated API actions extend the local deadline according to the selected mode. On expiry, remove OTP codes and form secrets and close the upstream session on a best-effort basis. See [session behavior](docs/USER_GUIDE.md#session-and-keyboard-behavior).
- Keep OTP activation and group scope while Passwords is unavailable. Deny access on OTP requests and resume on reload when the installed dependency is compatible. Allow stable 2026.11.20 through 2026.11.29 after checking the required Passwords interfaces. See [dependency lifecycle](docs/DEPENDENCY_LIFECYCLE.md).
- Translate the app body into German and English. Select the first supported browser preference, match regional variants to the base language and fall back to English. The Nextcloud shell follows its own language policy. See [localization and verification](docs/LOCALIZATION.md).
- Localize vault, list and clipboard messages, the creation dialog, required and length validation, plural notices and accessible labels. Use the localized Cancel action or Escape to close an idle dialog.

### Build, verification and maintenance

- Publish the verified ZIP and TAR.GZ with versioned `app-114` assets. The maintainer accepted the 1.1.3 → 1.1.4 upgrade on the localhost Docker Compose fixture. [Release and verification](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.1.4)
- Record the maintainer-confirmed [production AIO upgrade from 1.1.3 to 1.1.4](docs/VALIDATION_1.1.4.md) on Nextcloud 35.0.3 with PostgreSQL and Redis locking. OTP was briefly disabled for the file exchange while the Nextcloud status checks showed no maintenance mode.
- Fix packages built with Node.js 22 by permitting absent optional dependencies outside the verified bundle. Bundled packages and installed notice files still undergo the existing license checks.
- Define the reviewed Passwords build once in PHP. The runtime derives its maintenance range from that value, and the Python installers use the exact reviewed build.
- Compile into `.build/vite/` and publish the verified JS and CSS into the paths used by Nextcloud.
- Restore GitHub Actions for pushes to `main` and pull requests targeting `main`. Stabilize the virtual-clock dialog test and record the successful hosted checks. See [development verification](docs/DEVELOPMENT.md#verification-on-2026-11-20).
- Record the zlib and zlib-ng comparison for reproducible content verification and the completed GitHub release-attestation checks. See [archive comparison](docs/DEVELOPMENT.md#controlled-comparison-for-issue-16) and [release integrity](docs/VALIDATION_1.1.3.md#github-release-integrity).
- Retire the superseded `release/v1.0.1-appinfo-schema` branch. The original candidate is preserved in [PR #5](https://github.com/RamonP12/nextcloud-passwords-otp-extension/pull/5).

## [1.1.3] – Branding and direct code copying (2026-11-19)

- Use **Passwords OTP Generator** in Nextcloud app administration, navigation and the app heading. The shield icon contains a transparent, diagonal key. The app ID remains `passwords_otp`.
- Copy the displayed TOTP code by clicking it or using Enter or Space on the focused code. The separate **Code kopieren** button remains available. Both controls share the same validation and clipboard feedback.
- Publish verified ZIP and TAR.GZ packages from the merge commit. Record the maintainer’s localhost upgrade, the separate SQLite upgrade/rollback and the distribution checks in [1.1.3 verification](docs/VALIDATION_1.1.3.md).
- Record post-release PostgreSQL/Redis verification and one [maintainer-confirmed manual AIO replacement](docs/VALIDATION_1.1.3.md#maintainer-confirmed-production-aio-replacement-2026-11-19) from internal 0.7.3 to 1.1.3.
- Document the Apps icon cache workaround and manual OTP reactivation after AIO 15.1.1 upgraded Nextcloud to 35.0.3. See the [production upgrade record](docs/VALIDATION_1.1.3.md#production-aio-core-upgrade-and-otp-reactivation).

## [1.1.2] – Passwords dependency and tar.gz distribution (2026-11-19)

- Require Passwords **2026.11.20**, installed and enabled, with matching installed/on-disk metadata before accepting the dependency. Other versions fail closed until a compatibility review explicitly adds support.
- Add a public Nextcloud prerequisite migration for new installation registration, activation checking, dependency disable handling and a scheduled fallback. No OTP data tables or record conversions are introduced. Files may already be downloaded before installation registration is rejected.
- Keep per-user/group authorization separate from global dependency failure. Do not globally disable OTP because one user lacks Passwords access. Do not automatically re-enable OTP when Passwords returns.
- Add deterministic single-root `passwords_otp-1.1.2.tar.gz` distribution with the exact verified runtime payload; retain ZIP transport for existing transactional installation tools. Extend archive tests to hostile paths, links, duplicate/hidden payloads and signed-stage changes.
- Add a separate signing workflow with Nextcloud 35 signature-format validation, real cryptographic checks, mandatory Nextcloud certificate-trust verification and detached archive-signature verification. Correct the leading-slash hash-path assumption in draft PR #9. No real release signing key/certificate was provided, and no App Store publication is claimed.
- Align version, `app-112` assets, package inventory and installer checks with 1.1.2, including the new migration/job bookkeeping. Preserve previous public tags/assets and historical evidence.
- Document current component verification and the additional disposable localhost lifecycle acceptance in [1.1.2 verification](docs/VALIDATION_1.1.2.md) and [dependency lifecycle](docs/DEPENDENCY_LIFECYCLE.md). The five accepted Vue checks on 1.1.0 are not proof of the new lifecycle behavior.

Ordinary GitHub artifacts remain unsigned, with `production_approved=false`. Verification for this release was local. Dependency enforcement does not convert internal Passwords interfaces into public APIs or resolve the broader WebUI bearer-token scope.

## [1.1.1] – Nextcloud Vue edition (2026-11-19)

- Include the complete Vue migration developed and verified as the internal 1.1.0 candidate below. Version 1.1.0 was not published as a separate GitHub release.
- Clarify that a newly created OTP entry is stored together with the user's other passwords in the Passwords app, which also provides editing, deletion and sharing.
- Remove the bottom **Sicherheit und Bedienung** disclosure from the interface. Session verification, secret clearing, clipboard guards and the documented security boundaries are unchanged.
- Align application metadata, package/lock versions, build markers, generated `app-111` assets, package validation and installer mappings with 1.1.1. Preserve the prior 1.1.0 mapping for local verification and rollback.
- Record the maintainer's successful five-point localhost acceptance of the 1.1.0 Vue candidate separately from the final 1.1.1 regression and package checks. See [1.1.1 verification](docs/VALIDATION_VUE_1.1.1.md).
- Keep the dependency versions and authentication/TOTP/CSE implementation unchanged. No database or stored-record migration is required.

Distribution remains an unsigned, version-matched GitHub ZIP. GitHub Actions was not used; local acceptance does not establish a production AIO/PostgreSQL upgrade path or Nextcloud App Store approval.

## [1.1.0] – Vue migration candidate (unreleased)

- Migrate the complete app presentation to Vue 3.5.45 and Nextcloud Vue 9.14.1: application content, vault authentication, search/list, status cards and new-entry dialog.
- Separate application lifecycle and OTP presentation from DOM rendering. Keep the existing domain session, parser, cryptography, Passwords client and create-once policy.
- Preserve mandatory session/window checks, stale-response protection, synchronous clipboard validation, filtered-account denial, input clearing and pagehide/BFCache handling. Add focused regression coverage for the Vue rendering boundary.
- Replace the imperative frontend build with a pinned Vite/official Vue-plugin build producing one ES module and one stylesheet. Keep dependencies local, production devtools disabled and development fixtures outside the runtime.
- Extend package checks to bind actual bundled modules to a reviewed production dependency and original-license inventory; preserve archive, hash, path and provenance checks.
- Rework compiled-browser tests to exercise the actual production application, client/libsodium and WebCrypto with synthetic API responses. Document current live-server integration separately from the historical release.
- Include the missing appinfo `<bugs>` URL identified in PR #5 without merging or publishing its separate 1.0.1 branch.
- Retain first-install-only AIO behavior, version-matched tooling and earlier localhost rollback asset mappings. No production AIO upgrade or signed App Store release is added; PR #9 remains separate.
- Retain a manual-only GitHub Actions workflow during the migration. Local evidence is documented in the [migration report](docs/NEXTCLOUD_VUE_MIGRATION.md).

The app's German wording and explicit copy button remain. Full localization (#6) and clicking the code to copy (#7) are separate features. **Published v1.0.0 source, tag, release assets and historical test reports are unchanged.**

## [1.0.0] – initial public source baseline (2026-11-10)

- Independent TOTP viewer for personal and shared Nextcloud Passwords records.
- Local WebCrypto TOTP generation, search, countdown and explicit copy action.
- New Passwords entry creation with OTP custom field and session/authorization safeguards.
- Passwords master-passphrase, compatible CSE and secondary-challenge handling.
- Session verification before new TOTP time windows and on page focus.
- Scoped first-install AIO tool with checksum validation, explicit confirmation, verification and guarded disable/rollback.
- Public project metadata, security policy, development instructions and licensing.

**Compatibility:** Nextcloud 35.0.2, Passwords 2026.11.20; broader versions are unverified.

**Post-release acceptance (2026-11-11):** The **exact published v1.0.0 ZIP** passed installation and functional verification in the maintainer's disposable local Nextcloud 35.0.2.2 / Passwords 2026.11.20 / Docker Compose / MariaDB fixture: **10/10 blocks, 49/49 checks**. See [local acceptance](docs/LOCAL_ACCEPTANCE_v1.0.0_2026-11-11.md). The verified ZIP remains bound to tag `v1.0.0` (source commit `56d6de06e4825c9bd03b4b07dec5825d64228390`); **no tagged code or release asset has been changed**. Fresh published-ZIP AIO/PostgreSQL acceptance remains outstanding. No general production approval is claimed.

**Earlier internal versions:** 0.7.3 was not publicly released. An installation already running an internal candidate requires a separately developed and tested upgrade procedure.
