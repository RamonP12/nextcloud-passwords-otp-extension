# Nextcloud tar.gz distribution and App Store signing

## Store-readiness review (2026-12-30)

The [App Store conformity review](APPSTORE_CONFORMITY_REVIEW_2026-12-30.md) records AS01–AS09 and questions P01–P11, with evidence and tracking issues #51–#56 under #14. Resolve the applicable Store gates and verify the final candidate before signing/publication. The current release remains unsigned; no official certificate, upstream approval, or verified 500-user capacity is claimed.

## Status of 1.3.0

**GitHub distribution only.** The [published v1.3.0 release](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.3.0)
contains two compiled archives. Both are unsigned for Nextcloud. Signing and
App Store publication remain open in [#14](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/14).

| Starting point | Attached release file | Procedure |
| --- | --- | --- |
| Existing 1.2.0 installation | `passwords_otp-1.3.0.tar.gz` | [Manual AIO upgrade](INSTALLATION.md#manual-aio-upgrade) |
| Disposable AIO instance without OTP | `passwords_otp-1.3.0.zip` | [First installation](AIO_MANUAL_INSTALL.md) with the [v1.3.0 tools](https://github.com/RamonP12/nextcloud-passwords-otp-extension/tree/v1.3.0/scripts) |

Download the matching `.sha256` file and `BUILD.json`. Check the
[published SHA-256 values](RELEASE_1.3.0.md#verification-scope) and source commit
`fabeadce116b2ed90f1935cc0c68a1b15fdc2be1` before extraction. Both archives
contain the same 16 payload files and manifest under one `passwords_otp/`
directory. GitHub's automatic source snapshots lack the compiled JS and CSS.

The [production verification](VALIDATION_1.3.0.md) covers one manual TAR.GZ
upgrade. Keep private staging files and backups outside the Nextcloud web root.
Remove any temporary swap directory from the web root immediately after the
swap and run `occ integrity:check-core -v`. A successful core scan does not
verify an app signature. The released manifest retains `production_approved=false`.

## What is verified

`scripts/release.py` creates the ordinary TAR from the verified ZIP payload.
The example below repackages a **local build** after a successful
`python3 scripts/local.py --build` in a clean checkout. Use the scripts from
that same commit. The locally calculated hash binds this operation to the chosen
ZIP. For a downloaded ZIP, use the independently published release digest.

```fish
set commit (git rev-parse HEAD)
set otp_version (node -p 'require("./package.json").version')
set package_dir ".build/$commit/package"
set zip "$package_dir/passwords_otp-$otp_version.zip"
set zip_sha (sha256sum "$zip" | string split ' ' | head -n 1)

# Alternative output path: the normal release build already produces its TAR.
python3 scripts/appstore_package.py unsigned \
    --zip "$zip" --sha256 "$zip_sha" \
    --output ".build/passwords_otp-$otp_version-manual.tar.gz"
```

The ZIP gate checks the current version's exact runtime allowlist and manifest.
The TAR gate checks identical bytes, a single app root, bounded compressed and
expanded size, file modes, directory set, and complete contents. It rejects
duplicate names, traversal, additional roots, links, devices, unexpected owners,
extra files and hidden trailing archives. Metadata and gzip timestamps are fixed;
two constructions must be byte-identical. The 20 MB compressed limit is decimal
and therefore no larger than the documented App Store limit.

The Store workflow uses two signatures.

| Signature | What it covers | Verification |
| --- | --- | --- |
| `appinfo/signature.json` | The signed runtime file inventory | Nextcloud code integrity check and the Nextcloud signing trust roots |
| Detached Base64 SHA512 signature | The final compressed tar.gz bytes | App Store download verification using the registered application certificate |

A SHA256 checksum proves byte identity relative to a known checksum. It is not
either of these signatures. A GitHub commit/tag signature also does not replace
Nextcloud signing.

## Future signing procedure

Before preparing a future Store release, validate the metadata against the
[Store requirements](https://nextcloudappstore.readthedocs.io/en/latest/developer.html),
obtain the app certificate and complete ownership registration. Review the
Passwords dependency and [token scope](https://github.com/RamonP12/nextcloud-passwords-otp-extension/issues/1)
separately. Signing verifies origin and integrity without restricting API access.

Use a controlled release host with a working Nextcloud 35 instance, PHP,
OpenSSL and the Nextcloud-issued certificate for `passwords_otp`. The private key
must remain outside the repository, package and signed staging directory. The
script never reads private keys, creates certificates, contacts the Store, or
uploads files.

The following Fish example assumes the ZIP variables above are set. Replace
`/absolute/path/to/nextcloud/occ` with a working Nextcloud installation on the
release host. A Docker-only installation must make the staging directory and
signing material available securely to its PHP process; do not paste private keys
into commands or chat.

```fish
set stage ".build/appstore-signing-$otp_version"
set app "$stage/passwords_otp"
set occ /absolute/path/to/nextcloud/occ
set key ~/.nextcloud/certificates/passwords_otp.key
set certificate ~/.nextcloud/certificates/passwords_otp.crt
set signed_tar ".build/passwords_otp-$otp_version-signed.tar.gz"

python3 scripts/appstore_package.py stage \
    --zip "$zip" --sha256 "$zip_sha" --output "$stage"
and php "$occ" integrity:sign-app \
    --path "$app" --privateKey "$key" --certificate "$certificate"
and python3 scripts/appstore_package.py package \
    --zip "$zip" --sha256 "$zip_sha" --signed-app-dir "$app" \
    --occ "$occ" --output "$signed_tar"
```

The packaging command requires exactly the original files plus
`appinfo/signature.json`. It verifies the hash inventory and RSA-PSS signature,
then invokes the actual `integrity:check-app passwords_otp --path ...` command.
Nextcloud verifies certificate trust and scope; missing or failed checks stop
packaging. The signed directory is reread afterwards to detect intervening
changes. An unsigned app cannot accidentally pass through Nextcloud's
“no signature, skip check” path because the package gate requires the signature.

Nextcloud 35 uses **relative paths without a leading slash** in its signed hash
inventory. Its code-signature algorithm and JSON encoding differ from the
detached archive signature. This implementation follows the versioned core
source and corrects the incompatible leading-slash assumption in draft PR #9.

After successful signed packaging, create and verify the detached signature:

```fish
openssl dgst -sha512 -sign "$key" -out "$signed_tar.sig" "$signed_tar"
and openssl base64 -A -in "$signed_tar.sig" -out "$signed_tar.sig.base64"
and set tar_sha (sha256sum "$signed_tar" | string split ' ' | head -n 1)
and python3 scripts/appstore_package.py verify-detached \
    --archive "$signed_tar" --sha256 "$tar_sha" \
    --signature "$signed_tar.sig.base64" --certificate "$certificate"
```

`verify-detached` checks the SHA256 and cryptographic archive signature. It
explicitly reports **certificate trust not checked**: it does not replace the
earlier Nextcloud check, registered App Store ownership, or the Store's checks.
Use the same certificate for both signing stages. Never change the signed app
files or TAR after signing. Rebuild and sign again if any byte changes.

For an approved future distribution, attach the exact signed TAR to a new
release. Preserve existing tags, checksums and assets, including v1.2.0 and
v1.3.0. Fetch the public HTTPS URL and verify the downloaded bytes and detached
signature again before submitting that URL and signature to the registered
Store account. The [full verification workflow](DEVELOPMENT.md#github-actions)
produces an unsigned test package and never publishes to the App Store.

## Compatibility boundaries and evidence

The public App Store metadata must still satisfy the applicable schema and
policy. Passwords is a required companion. See the [dependency policy](DEPENDENCY_LIFECYCLE.md).
That enforcement does not turn Passwords-internal PHP
classes into a supported public API. Upstream API stability and the token
privilege boundary remain separate review topics.

The packaging tests use synthetic payloads and short-lived, self-signed RSA
certificates created in a temporary directory. They test real OpenSSL signature
verification, forged signatures, altered payloads, hostile archives and
rejection at the trust gate. Test keys are deleted and are never release inputs.
No test fixture is evidence of a Nextcloud-issued certificate or Store approval.

## Primary references

- [Nextcloud 35 release process](https://docs.nextcloud.com/server/stable/developer_manual/app_publishing_maintenance/release_process.html)
- [App Store developer guide: certificate, registration, release and archive structure](https://nextcloudappstore.readthedocs.io/en/latest/developer.html)
- [App Store REST API: HTTPS download, size and detached signature](https://nextcloudappstore.readthedocs.io/en/stable/api/restapi.html)
- [Nextcloud 35.0.2 code-signature format and certificate trust checks](https://github.com/nextcloud/server/blob/v35.0.2/lib/private/IntegrityCheck/Checker.php)
- [Nextcloud 35.0.2 integrity:check-app command, including forced verification and unsigned skip](https://github.com/nextcloud/server/blob/v35.0.2/core/Command/Integrity/CheckApp.php)
- [Nextcloud code-signing documentation](https://docs.nextcloud.com/server/stable/developer_manual/app_publishing_maintenance/code_signing.html)
