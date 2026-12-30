# Security Policy

## Supported versions

| Version | Status |
| --- | --- |
| 1.3.0 | Current GitHub release. Unsigned TAR.GZ and ZIP. [Package hashes](../docs/RELEASE_1.3.0.md#verification-scope) and [one verified production AIO upgrade](../docs/VALIDATION_1.3.0.md). |
| 1.2.0 | Previous GitHub release. Unsigned TAR and ZIP. [One production AIO upgrade](../docs/VALIDATION_1.2.0.md) passed using the TAR.GZ. |
| 1.1.4 | Previous GitHub release with localhost and single-installation AIO acceptance. [Version-specific verification](../docs/VALIDATION_1.1.4.md) |
| 1.1.3 | Historical GitHub release. Unsigned TAR/ZIP, verified localhost upgrade and OTP functions. See the [verification record](../docs/VALIDATION_1.1.3.md) for the acceptance limits. |
| 1.1.2 | Historical Vue release with documented Passwords prerequisite and localhost lifecycle checks |
| 1.1.1 | Historical Vue release; superseded, tag and assets unchanged |
| 1.1.0 source candidate | Superseded internal Vue candidate; not published as a separate release |
| 1.0.0 | Published unofficial release; historical, restricted compatibility evidence; tag/assets unchanged |
| Earlier internal candidates | Unsupported; never distributed as public releases |

## Report security vulnerabilities privately

**Report vulnerabilities through [GitHub Private Vulnerability Reporting](https://github.com/RamonP12/nextcloud-passwords-otp-extension/security/advisories/new)** using the repository's **Report a vulnerability** action.

Do **not** disclose vulnerability details in public GitHub issues, discussions, or pull requests. No alternative confidential reporting channel is advertised. The maintainer will triage incoming private reports and coordinate disclosure where possible.

Include the affected version and source commit, impact and reproduction steps using **synthetic** data. For a session failure, supply the stage, reason and optional HTTP status from the [local diagnostic](../docs/USER_GUIDE.md#understand-a-session-check-failure). Never attach real QR images, setup links, clipboard captures, Passwords exports, OTP secrets or codes, passwords, cookies, bearer tokens, CSE proofs or unredacted HTTP requests.

## Security boundaries

The app relies on the original Nextcloud Passwords WebUI bearer token. That token has more privileges than the OTP viewer's UI; browser-side request allowlists cannot create a server-enforced least-privilege credential. This architectural limitation remains openly tracked in [issue #1](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1).

The [1.3.1 development build](../docs/RELEASE_1.3.1_PREPARATION.md) caps local OTP inactivity at five minutes and retains any shorter valid Passwords limit. It is not a published release. The upstream token and session lifetime limitations remain. See [S04](../docs/SECURITY_REVIEW.md#s04--server-side-session-closure-and-inactivity).

For [1.3.0](../docs/SECURITY_REVIEW.md), account for the following limits.

- HTTPS and Web Locks allow one active OTP tab per installation within a browser storage partition. Other profiles and devices can work independently. Locking the vault keeps the tab reserved and leaves the Nextcloud login active.
- Focus loss pauses codes. Hiding or freezing the page also clears sensitive form inputs and cancels pending imports. Only a read-only session check may retry once on connection failure or timeout. The app never automatically repeats a save.
- Shared accounts refresh every 60 seconds while visible. Removing a share cannot revoke a previously copied setup key. Rotate an exposed secret at the relying service.
- QR images and setup links contain reusable secrets. The app processes them locally. Confirm the preview before saving and remove screenshots and clipboard history separately. Passwords and OTP keys in one vault may be compromised together.

The app also depends on internal Passwords integration interfaces and cannot guarantee immediate remote token revocation when a browser tab closes. Since 1.1.4, the app validates Passwords on OTP requests and preserves the configured activation scope when Passwords is unavailable. The integration still uses private Passwords interfaces. The [dependency lifecycle](../docs/DEPENDENCY_LIFECYCLE.md) distinguishes global dependency loss from per-user group denial and documents fallback detection timing. See the [technical security review](../docs/SECURITY_REVIEW.md).

## Distribution and verification

The [1.3.0 verification record](../docs/RELEASE_1.3.0.md#verification-scope) separates automated checks, lab activity and one production upgrade. Use the [manual upgrade checklist](../docs/INSTALLATION.md#manual-aio-upgrade) for existing AIO installations. Keep private backups outside the web root and check core integrity before testing and after cleanup. The ZIP tool only handles first installations.

The archives remain unsigned for Nextcloud. The [Store packaging procedure](../docs/APPSTORE_PACKAGING.md) describes future signing. [CI](../docs/DEVELOPMENT.md#github-actions) selects checks by change type. A passing documentation run provides no new runtime or production evidence. Earlier verification records apply to their respective versions.

The maintainer will assess and coordinate reports where possible. There is no guaranteed response time, security certification, or general production approval.
