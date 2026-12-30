# Store preparation after the 2026-12-30 review

This implementation updates the 1.3.1-dev branch. The [review](APPSTORE_CONFORMITY_REVIEW_2026-12-30.md) describes the earlier baseline. No release, production change, third-party approval or new S01–S04 decision is implied.

## AS01 and AS06 — #51

The initial state uses Nextcloud loadState. Only non-credential configuration is supplied and Nextcloud may retain this state in its own cache. The bootstrap reads getRequestToken at request time and rejects absent or invalid tokens. The effective Nextcloud language drives the server template, app and dialog, with English fallback. The three direct library pins were already in the dependency graph. Run the [live language matrix](../tests/integration/README.md#browser-language-matrix) including forced settings before release.

## AS02 and AS05 — #52

Source review covers Passwords 2026.11.20 and passwords-client 1.0.0-beta.6167. The client SettingRepository.findByNames and server SettingsApiController.get support a named read via POST settings/get. Opening requests only user.session.lifetime and client.session.keepalive. Creation requests only user.encryption.cse and user.password.security.hash. The blanket settings/list operation was removed from the allowlist. The sole vault mutation remains explicit creation.

PasswordObjectHelper.getApiObject without model returns IDs and revisions, insufficient for OTP detection. The full model includes fields unrelated to OTP. The app immediately detaches the parsed response from the client and projects the list to ID, custom fields, CSE metadata, label and username before asynchronous processing. Only creation verification also projects the target record's password and revision. This reduces retention, without reducing password/list network bytes or guaranteeing memory erasure. No persistent cache or change to share refresh, encryption, mobile fields or the broad credential was introduced.

The redundant private request-options override has been removed. The remaining transport override applies destination, operation, credential, redirect, cache, referrer and cancellation controls before dispatch. The upstream request.before event occurs after request construction and does not provide an equivalent supported replacement. The PHP helper loads or creates the WebUI credential. SessionApiController.close deletes the current API session. Neither observation establishes a public contract or guarantees isolation across clients. Keep the integration and Store acceptance open pending P01–P09 and P11. Verify settings reads and concurrent native/OTP session behavior on a disposable installation before distribution.

## AS03 — #53

See [source pins and notice status](../THIRD_PARTY_NOTICES.md#source-access-for-the-development-bundle). The exact upstream client archive also lacks a separate notice. P10 and release-specific source availability remain open.

## AS04 — #54

The presenter now publishes a single snapshot after each complete batch and still clears codes immediately before session checks. Search continues to change visibility without resetting the authorization epoch. All authorized accounts remain available for immediate filter changes. The regression test in tests/js/presenter.test.mjs uses synthetic metadata and signatures and counts rows delivered to the publisher.

| Accounts per vault | Previous steady tick | New steady tick | New initial rows | New rollover rows |
| ---: | ---: | ---: | ---: | ---: |
| 50 | 2,500 | 50 | 150 | 100 |
| 250 | 62,500 | 250 | 750 | 500 |
| 500 | 250,000 | 500 | 1,500 | 1,000 |
| 1,000 | 1,000,000 | 1,000 | 3,000 | 2,000 |

For a separate server acceptance, use isolated synthetic users and representative personal/shared CSE and non-CSE vaults. Record server resources, PHP worker count, database, version matrix and baseline. Ramp through 50, 250 and 500 users and report concurrent active vaults separately. Include synchronized reloads, normal copies, locks, revocations and idle expiry, without disabling session checks. Record errors, latency percentiles, CPU, memory, query counts and queue growth. Require no cross-user disclosure, stale copies after failed authorization, or security-policy regressions. Agree deployment-specific latency and resource budgets before the run. No 500-user capacity claim follows from the presenter tests.
