# Passwords OTP Generator 1.2.0 verification

## Production AIO upgrade

**PASS on one existing installation, 2026-12-16.** The maintainer upgraded
`passwords_otp` from 1.1.4 to 1.2.0 with the published TAR.GZ and confirmed
all six browser checks. Nextcloud remained out of maintenance mode. OTP was
briefly disabled while its files were replaced.

| Item | Verified value |
| --- | --- |
| Nextcloud AIO | Nextcloud 35.0.3 (internal version 35.0.3.2) |
| Passwords | 2026.11.20, enabled |
| OTP | 1.1.4 → 1.2.0, enabled for all users before and after |
| Release | [v1.2.0](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.2.0) at [`8201bcbc82218203b9221ccfdb181f973dd03f0a`](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/8201bcbc82218203b9221ccfdb181f973dd03f0a) |
| Archive | `passwords_otp-1.2.0.tar.gz` · [published SHA-256](RELEASE_1.2.0.md#verification-scope) |

### App-only upgrade procedure

1. **Check the starting state.** Confirm a successful backup and a recovery
   plan. Record Nextcloud status, both app versions, the OTP path and the
   activation scope. On AIO, run `occ` as `www-data` in the Nextcloud
   container. Check `occ status --output=json`, `occ app:getpath passwords_otp`
   and `occ config:app:get passwords_otp enabled`.
2. **Verify and stage the package.** Check the [release downloads](INSTALLATION.md#previous-github-release-120),
   the source commit and the 16 payload hashes in `BUILD.json`. Stage the
   compiled `passwords_otp/` directory separately on the same persistent
   volume and keep a copy of 1.1.4.
3. **Replace OTP only.** Disable OTP with `occ app:disable passwords_otp`,
   confirm it is disabled and swap in the staged directory at the original
   path. The accepted installation used `occ app:enable passwords_otp` for
   its existing all-user scope. For restricted installations, verify the
   original group IDs and restore them explicitly with `--groups`. Stop
   if the scope is uncertain or registration fails. Keep the backup and
   inspect the app path, registration and logs before retrying.
4. **Check the live deployment.** Verify the registered version, activation
   scope and installed files. Confirm `maintenance=false` and
   `needsDbUpgrade=false` in Nextcloud. Fetch `js/app-120.mjs` and
   `css/app-120.css` over HTTPS. Both returned HTTP 200 with the expected
   media types and SHA-256 values matching the manifest. The maintainer
   reported `OTP_DOWNLOAD_PASS` and `OTP_TECH_PASS`.
5. **Verify in the browser before cleanup.** After the checks below, the
   maintainer removed the temporary old app directory and installation files.
   The final status check confirmed both apps were active (`OTP_CLEANUP_PASS`).

### Browser checks

| Check | Observed result |
| --- | --- |
| Open the vault | The vault opened successfully. |
| Mask and reveal | Codes started masked and **Show** revealed a code. |
| Copy and sign in | The target service accepted the copied code. |
| Refresh accounts | The manual refresh completed. |
| Lock vault | The manual lock worked. |
| Check Nextcloud Apps | The administration page showed version 1.2.0. |

### Scope of acceptance

This result covers the manual TAR.GZ upgrade on this installation. The
[AIO ZIP installer](AIO_MANUAL_INSTALL.md) handles first installs only.
Full-stack testing of that installer, a group-scoped upgrade and production
rollback remain open. Keep a recoverable backup independent of temporary
staging files. The unsigned release retains `production_approved=false`.

The [release verification record](RELEASE_1.2.0.md#verification-scope)
separates build checks and earlier lab observations. Real background-tab,
focus and cross-tab logout coverage remains incomplete. The cause of the
early session lock (finding F) remains open.
