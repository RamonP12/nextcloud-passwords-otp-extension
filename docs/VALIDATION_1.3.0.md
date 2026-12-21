# Passwords OTP Generator 1.3.0 production verification

**PASS on 2026-12-21.** The maintainer upgraded one existing Nextcloud AIO
installation from 1.2.0 to 1.3.0 and confirmed all 21 browser checks. A
temporary directory initially blocked the core integrity scan. The maintainer
[resolved the warning](#core-integrity-incident) and repeated the scan after cleanup.

| Item | Observed on this installation |
| --- | --- |
| Release | [v1.3.0](https://github.com/RamonP12/nextcloud-passwords-otp-extension/releases/tag/v1.3.0) at [fabeadc](https://github.com/RamonP12/nextcloud-passwords-otp-extension/commit/fabeadce116b2ed90f1935cc0c68a1b15fdc2be1) |
| Archive | `passwords_otp-1.3.0.tar.gz` from [the published release](RELEASE_1.3.0.md#verification-scope) |
| SHA-256 | `efabe70e3d195695be87a9d22a50c851de2fd144613d3537fc76b78bf691b429` |
| Nextcloud | 35.0.4 (internal version 35.0.4.3), PHP CLI 8.4.29 |
| Passwords | 2026.11.20, enabled throughout |
| Passwords OTP | Enabled for all users before and after the upgrade |

## Deployment evidence

The backup service reported success. The maintainer also archived the installed
1.2.0 app on the host, recorded its version and activation scope, and verified
its manifest and all 16 files against the earlier release.

The published TAR.GZ, checksum file and `BUILD.json` matched the expected
SHA-256 values. The embedded manifest matched the downloaded copy and
identified the release commit. All 16 payload files matched before and after
installation. Only OTP was briefly disabled for the directory swap. Nextcloud
remained out of maintenance mode.

The maintainer fetched both assets over HTTPS with cache revalidation. Both
response bodies matched the manifest.

| Asset | HTTP | Media type | Bytes | SHA-256 |
| --- | --- | --- | ---: | --- |
| `js/app-130.mjs` | 200 | `text/javascript` | 1,174,643 | `df893e7c27fca765a95bcf416a91d2bb06daa660ee26fa25eeea32323b2b9b4c` |
| `css/app-130.css` | 200 | `text/css` | 73,982 | `7d6a76fb2fe5604dd39edb0e27aaa0a9b6b6fe481b087b2c8f7de6eb134364a5` |

## Core integrity incident

The upgrade left a root-owned staging directory with mode `0700` directly
under `/var/www/html`. It held the previous app and the downloaded archive.
The core scanner running as `www-data` could not traverse it. Nextcloud
reported `core / EXCEPTION` with `RecursiveDirectoryIterator` and
`Permission denied`. The exception prevented a complete core check.

After checking the independent host backup and the old app manifest, the
maintainer moved the staging directory to a private temporary location outside
the web root. `occ integrity:check-core -v` returned `No errors found`.
A rescan in Administration → Overview cleared the warning. The active app,
core files and permissions stayed unchanged during this correction.

For future upgrades, follow the [manual AIO upgrade checklist](INSTALLATION.md#manual-aio-upgrade).
In particular, move any temporary swap directory out of the web root
immediately after exchanging directories, before starting browser tests.

## Browser acceptance

| Area | Passed | Observations |
| --- | ---: | --- |
| Vault and codes | 8/8 | Opened the vault, checked initial masking, revealed a code, signed in with a copied code, confirmed masking after a window switch, refreshed accounts, locked the vault and reopened it. |
| Single active tab | 6/6 | The second tab showed no accounts and stayed blocked on retry. Locking the vault in the first tab kept the reservation. Closing the first tab released it. Retrying in the second tab and opening the vault restored the masked account list. |
| QR file and tab change | 2/2 | The preview matched the fixture and saving stayed disabled. Hiding the tab cleared the import and showed the cancellation notice. |
| Clipboard | 2/2 | Pasting a copied image and pasting a screenshot produced the same preview. |
| Link and invalid images | 3/3 | The TOTP link reproduced the preview and the input cleared. A non-TOTP URL and two QR codes in one image produced the expected distinct errors without an import preview. |

The valid previews showed the expected issuer and account, SHA-256, eight
digits, a 45-second period and a 256-bit key. The maintainer cancelled the imports
without creating a production record. Saving and independent TOTP comparison
were covered in the [earlier development lab](RELEASE_1.3.0.md#isolated-nextcloud-lab).

## Final state and limits

After removing the temporary container copy and downloads, the maintainer
rechecked the retained host backup. The container was healthy. OTP 1.3.0
remained enabled for all users, the installed manifest matched, and Nextcloud
reported `maintenance=false` and `needsDbUpgrade=false`. The final core
integrity check again returned `No errors found`.

This result covers one manual TAR.GZ upgrade. The ZIP first-install tool,
group-restricted upgrades, a production rollback and saving a new import in
production remain outside this check. The unsigned release retains
`production_approved=false`.
