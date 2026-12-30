# App Store conformity review — 2026-12-30

See [subsequent implementation progress](APPSTORE_PROGRESS.md) for changes after this review snapshot.

## Status and scope

Review of the complete 167-file source tree at [`e242d954086ff2c5134b231b254c09f7ae694a8d`](https://github.com/RamonP12/nextcloud-passwords-otp-extension/tree/e242d954086ff2c5134b231b254c09f7ae694a8d) (1.3.1-dev). Current published release remains 1.3.0 (unsigned GitHub distribution). The app is a general multi-user companion, designed for at least 500 users; the church reference installation is not its capacity limit. No implementation, publication, signing, production deployment, external contact, or new risk acceptance is authorized by this record.

**Assessment:** No categorical exclusion of a dependent third-party app was found in the published rules. The dependency is essential, openly declared and enforced. Store eligibility is conditional, not approved. The central unresolved question is the supported integration with Passwords; licensing evidence, performance and final verification must also be resolved. A certificate is not an independent security audit or a guarantee of approval.

## Evidence

- Reviewed all tracked source, runtime/build packaging, metadata, dependency licensing, tests, documentation and integration boundaries.
- Fresh tests: JavaScript 334/334, original Passwords client integration 21/21, Python 110/110 (465 total); npm audit reported zero vulnerabilities on the reviewed lockfile. A scan is not a guarantee of security.
- Actual appinfo/info.xml validated against both App Store and NC35 XSDs. This does not constitute a real Store submission.
- PHP and live server integration were not freshly executed in the review environment (no PHP/Docker). [Successful CI for the reviewed commit](https://github.com/RamonP12/nextcloud-passwords-otp-extension/actions/runs/52786227996) is separate evidence; live signed installation, full load acceptance and release candidate verification remain outstanding.
- Existing strengths: independent AGPL app, metadata and dependency checks, public source/contact, HTTPS/CSRF and per-user/group checks, no privileged fallback or direct SQL, CSE/master-password workflow, local QR/TOTP processing, no observed own telemetry or intentional external user-data transfer, no modification of core/Passwords, built-in share authorization, pinned dependencies, deterministic packaging and reviewed notices. Native Passwords processing remains the upstream responsibility.

## Findings and release criteria

| ID | Priority | Issue | Requirement / acceptance |
| --- | --- | --- | --- |
| AS01 | High | #51 | Public Nextcloud APIs: use documented libraries instead of parsing internal DOM state/token. |
| AS02 | Critical clarification | #52 | Obtain a supported Passwords integration or a documented alternative and clarify Store acceptance. No automatic prohibition of all other-app internals was established. |
| AS03 | High | #53 | Resolve exact original ISC notice and verify license/corresponding-source compliance for shipped dependencies. |
| AS04 | High | #54 | Remove quadratic presentation allocation and demonstrate the project target through representative performance tests. |
| AS05 | High | #52 | Find supported data minimization alternatives where feasible; document limitations and residual exposure. |
| AS06 | Medium | #51 | Respect the Nextcloud account/forced language, including early messages; retain EN/DE and fallback. |
| AS07 | Medium | #55 | Verify dependency lifecycle and actionable error UX, accessibility and compatibility. |
| AS08 | Medium | #56 | Confirm security maintenance, private reporting, source availability and human accountability. |
| AS09 | High | #14 | Obtain trusted certificate, register and sign a verified final archive, validate signed installation, then seek separate publication approval. |

The public-API, licensing, privacy, performance, lifecycle, contact and timely security-response principles follow the [official Store rules](https://docs.nextcloud.com/server/stable/developer_manual/app_publishing_maintenance/publishing.html). The specific implementations, 500-user target, test matrix and proposed maintenance target are project release criteria rather than exact Store mandates. AS02/AS05 require clarification, not an assumed acceptance or mandatory architecture rewrite. The table tracks Store readiness; it does not by itself expand the scope of 1.3.1 or authorize a release.

### AS01 / AS06 — Nextcloud integration

[src/main.js](https://github.com/RamonP12/nextcloud-passwords-otp-extension/blob/e242d954086ff2c5134b231b254c09f7ae694a8d/src/main.js#L8-L27) parses an internal initial-state input and chooses the browser language; [src/ap1/bootstrap.mjs](https://github.com/RamonP12/nextcloud-passwords-otp-extension/blob/e242d954086ff2c5134b231b254c09f7ae694a8d/src/ap1/bootstrap.mjs#L20-L23) reads the head's request-token attribute. Replace these accesses with documented `@nextcloud/initial-state` (loadState), `@nextcloud/auth` (getRequestToken), and official language selection (e.g. `@nextcloud/l10n`). These packages are already in the locked graph; pin direct use and revalidate notices/bundle. The server supplies initial state via public OCP APIs. Preserve existing secure bootstrap behavior. [templates/main.php](../templates/main.php) currently has English-only initial/no-JavaScript text; respect the selected/forced account language. No requirement to add all languages. Test shell/dialog stacking, accessibility and supported browsers.

### AS02 / AS05 — Passwords integration and privacy

Reviewed [PasswordsAuthAdapter.php](../lib/Service/PasswordsAuthAdapter.php), [PasswordsDependency.php](../lib/Service/PasswordsDependency.php), [PageController.php](../lib/Controller/PageController.php), [upstream.js](../src/ap1/upstream.js), [session.mjs](../src/ap1/session.mjs) and [create.mjs](../src/ap12/create.mjs). The adapter uses upstream WebUI token/user-context helpers and route names; the bundled client extension overrides private upstream request methods. Structural dependency checks and version pinning do not establish a supported API contract. Public REST APIs and undocumented PHP/JS implementation interfaces must be distinguished.

The upstream password list response includes full allowed record fields, including non-OTP entries. For CSE, normal list handling decrypts custom fields and only selected metadata of valid OTP entries (special verification after creation); non-CSE data is not already end-to-end encrypted in the response. Minimize unnecessary transfer/processing where supported; find out whether field selection, safe filtering/pagination or an appropriate API exists. CSE may prevent server-side content filtering. No external telemetry was found in our app; no claim is made about all upstream features. The existing token limitation is already public in #1 and [SECURITY_REVIEW.md](SECURITY_REVIEW.md); detailed security reports belong in private disclosure, not issue threads.

### AS03 — licensing

The AGPL-3.0-or-later project and declared runtime licenses are generally compatible. [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) and the build inventory already document original notices, 289 locked package paths and the explicitly reconstructed ISC notice for `passwords-client` 1.0.0-beta.6167, whose npm package declares ISC and author Marius Wieschollek but lacks a separate original notice. Obtain the exact upstream attribution/source or authorized confirmation (P10); do not fabricate attribution. Confirm complete corresponding source and access/offer obligations for distributed GPL/AGPL components; retain evidence at immutable upstream revisions. The byte-length exception remains unbundled-only; no unresolved notice may enter the bundle silently. Sources: [ISC license](https://opensource.org/license/isc-license-txt), [project license](../LICENSE).

### AS04 — measured client performance

[src/ap3/ui.mjs:240–281](https://github.com/RamonP12/nextcloud-passwords-otp-extension/blob/e242d954086ff2c5134b231b254c09f7ae694a8d/src/ap3/ui.mjs#L240-L281) calls the whole-list publisher in a per-account loop. A synthetic Node test using the actual TotpPresenter, fixed ordinary 30-second time slot, ready session and fake asynchronous TOTP results counted published row objects (not HTTP requests or measured real server capacity):

| OTP accounts in one vault | Initial render/refresh row objects | Steady tick snapshots | Steady tick row objects |
| ---: | ---: | ---: | ---: |
| 50 | 5,100 | 50 | 2,500 |
| 250 | 125,500 | 250 | 62,500 |
| 500 | 501,000 | 500 | 250,000 |
| 1,000 | 2,002,000 | 1,000 | 1,000,000 |

Method: render synthetic valid TOTP account metadata (digits 6, period 30); count the lengths of all arrays received by publish until every row is copy-enabled; advance simulated time one second and measure refresh again. Dummy codes only; no real credentials, crypto, Vue rendering, network or server test. Typical steady tick allocations are O(N²). Batch publication and avoid unnecessary hidden-row work while preserving immediate masking/lock and authorization safeguards. Repeat benchmark and test realistic active vault concurrency, personal/shared entries, CSE, synchronized list refreshes and session checks, resource utilization and latency. At 500 simultaneously active vaults, the ordinary one-minute list-refresh policy alone implies roughly 500 list requests/minute, plus authorization checks and other calls; this is an estimate, not observed throughput. Do not relax session freshness or S04 to reach a performance target.

### AS07 / AS08 / AS09 — lifecycle, accountability and signing

Existing runtime version/availability and group checks enforce the essential Passwords dependency; the app-info XSD has no generic other-app dependency declaration for this version range. Verify fresh install without/with disabled/incompatible Passwords, install order, updates/downgrades, group restrictions, dependency loss and recovery, unsubscribe/job cleanup and uninstall/reinstall. Keep Passwords entries/shares intact and no automatic activation/removal. Provide clear actionable dependency diagnostics without exposing sensitive details. Verify responsive UI and accessibility.

Confirm private vulnerability reporting, maintainer ownership, supported versions, triage and hotfix/revocation process. A possible 72-hour initial response target for critical reports is a proposal, not an agreed SLA or official numeric rule. Human review is required for project release accountability; follow AI disclosure/DCO rules if contributing to the official Nextcloud repositories, including the certificate request. No prohibition on AI-assisted development of an independent app was identified and no retroactive git history rewrite is required.

Use [APPSTORE_PACKAGING.md](APPSTORE_PACKAGING.md) for the two signatures, archive inventory, version alignment, verified source/build, public HTTPS download and signed test installation. Obtain a certificate for `passwords_otp`; keep the private key under the maintainer's control. Do not sign/publish without separate approval. GitHub tag and SHA256 hashes are not substitute signatures.

## Questions to the Passwords maintainer (not yet sent)

| ID | Question | Priority | Tracker |
| --- | --- | --- | --- |
| P01 | Is the independent web companion architecture supported or welcome, and is there preferred integration guidance? | High | #52 |
| P02 | Is acquiring the WebUI credential for a separate authenticated companion supported; which public mechanism should be used? | Critical | #52 |
| P03 | Are supported alternatives available for internal token/user-context helpers and internal routing? | Critical | #52 |
| P04 | Does the client support a public transport/request customization hook instead of private overrides? | High | #52 |
| P05 | Are scoped/OTP-specific tokens possible in future? | Medium | #1, #52 |
| P06 | Is a minimal-field, filtered or paginated retrieval supported, including shared and CSE records? | High | #52 |
| P07 | Is `client.ios.otp` a supported long-term field/schema convention and interoperable with mobile clients? | High | #52 |
| P08 | Is partial field decryption and relevant CSE behavior a stable supported client API? | High | #52 |
| P09 | How are session ownership, expiry and closure scoped; can closing the OTP vault affect native Passwords web/other client sessions? | High | #52 |
| P10 | Can the original ISC notice and exact source revision for the pinned npm client be supplied? | High | #53 |
| P11 | What compatibility/support window, change signals and version strategy are recommended? | Medium | #52 |

No special permission to use open-source software is presumed necessary beyond license compliance, but upstream support and naming/compatibility clarity are desirable. The app is unofficial, not endorsed. Preserve Passwords data storage, existing shares, mobile interoperability and the master-password workflow. Do not imply cooperation or approval before an answer; discuss sensitive implementation details through an appropriate private channel.

## Prior security decisions and release boundary

- S01 (#1): remains open; revisit when Nextcloud 36 is stable. The pilot risk acceptance is not automatically a public distribution acceptance, and AS02/P05 clarification does not authorize early implementation of S01.
- S02: residual risk accepted; retain the common vault and shares.
- S03: residual risk accepted; optional existing-short-key indicator #46 remains separate.
- S04: five-minute local inactivity cap implemented in development (#48), preserving shorter upstream settings and best-effort remote closure; real integration acceptance pending.
- No additional risk acceptance or release approval. No new App Store work is automatically added to the ordinary unsigned 1.3.1 release scope. Plan Store remediation separately under #14. Recheck the applicable rules and dependencies at release time.

## References

- [Nextcloud app store rules](https://docs.nextcloud.com/server/stable/developer_manual/app_publishing_maintenance/publishing.html)
- [Nextcloud public JavaScript API](https://docs.nextcloud.com/server/stable/developer_manual/basics/front-end/js.html)
- [App Store app developer guide](https://nextcloudappstore.readthedocs.io/en/latest/developer.html)
- [App Store app-info schema](https://apps.nextcloud.com/schema/apps/info.xsd)
- [Nextcloud AI policy for contributions](https://github.com/nextcloud/.github/blob/master/AI_POLICY.md)
- [Security review](SECURITY_REVIEW.md), [release preparation](RELEASE_1.3.1_PREPARATION.md), [packaging](APPSTORE_PACKAGING.md), [tracking issue #14](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/14).
