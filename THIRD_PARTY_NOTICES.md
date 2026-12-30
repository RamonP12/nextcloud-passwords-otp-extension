# Third-party components and licensing

This project's own source is **AGPL-3.0-or-later**. Third-party components retain their original licenses. The **Nextcloud Vue edition** uses the exact versions and tarball integrity values in `package-lock.json`; it does not change the published v1.0.0 distribution.

| Component | Locked version | Declared license | Use |
| --- | --- | --- | --- |
| @nextcloud/vue | 9.15.0 | AGPL-3.0-or-later | Nextcloud UI components; component subpath imports |
| vue | 3.5.47 | MIT | Vue runtime and its exact-version runtime packages |
| [qr](https://github.com/paulmillr/qr) | 0.7.2 | MIT OR Apache-2.0 | Local QR decoding from image pixels via `qr/decode.js`, with both original license files |
| passwords-client | 1.0.0-beta.6167 | ISC | Existing Passwords client and encryption integration |
| libsodium-wrappers-sumo / libsodium-sumo | 0.8.4 | ISC | Existing upstream encryption dependency |
| @nextcloud/auth, axios, browser-storage, capabilities, event-bus, initial-state, l10n, logger, router | See inventory | GPL-3.0-or-later | Nextcloud libraries (auth, initial-state and l10n directly pinned in development) |
| @mdi/js | 7.4.47 | Apache-2.0 (icons; see original Pictogrammers notice) | Already embedded in Nextcloud Vue's distributed `mdi.mjs` chunk |
| dompurify | 3.5.1 | MPL-2.0 OR Apache-2.0 | HTML sanitization in Nextcloud components |
| minimatch | 11.0.25 | BlueOak-1.0.0 | Scoped override for webdav 5.12.0, excluded from the compiled browser code |
| rolldown | 1.4.0 | MIT | Vite 8-generated JavaScript runtime helper, including third-party notices |
| @vitejs/plugin-vue | 6.1.1 | MIT | Official Vue build plugin; not shipped as application code |
| vite | 8.4.2 | MIT | Build tool; not shipped as application code |
| esbuild | 0.28.2 | MIT | Existing client test bundler; not shipped as application code |
| axe-core | 4.14.1 | MPL-2.0 | Development accessibility checks; not shipped as application code |

## Exact inventory and fail-closed checks

[`scripts/runtime-licenses.json`](scripts/runtime-licenses.json) is the reviewed, machine-readable inventory of **289 package paths**, including nested versions. It pins each package's name, version, declared license, npm tarball integrity, and SHA256 hashes of the original notice files. Its graph includes production dependencies, optional dependencies and required peers. It also credits the Rolldown helper emitted by Vite, without following the build host’s native binaries. This deliberately over-includes packages whose code Vite removes, including some type and compiler packages.

Optional-only peer integrations are not followed: for example, Vue Router's optional Vite integration is a build tool, not browser application code. This exclusion is checked against the **actual emitted bundle**. The Vite build records dependency module paths and SHA256 of both emitted assets in `.build/bundle-modules.json`; the release script refuses an unmatched asset, an unreviewed package, a missing module input or an unsafe path. Build metadata also binds the complete frontend source tree and build configuration/lockfile hashes, rejects development output and excludes test fixtures or external runtime imports. `BUILD.json` records the contributing package paths and module count. The build report is local evidence, not a shipped runtime asset.

Every release ZIP and TAR contains **`THIRD_PARTY_LICENSES.txt`**. The generator collects complete original notice files from the locked installation, plus the explicitly sourced files described below. An optional-only package may be absent on a supported build host. Packaging omits its notice only when the validated bundle inventory confirms that it contributed no module. Installed optional packages are checked and credited normally. It supports GPL/AGPL, Apache, MIT, ISC, BSD, BlueOak and dual-license notices without treating MIT wording as a universal validity test. Supplemental `NOTICE` files are retained where present. Installed metadata, pinned file hashes, missing notices, symlinks and dependency-set changes are checked; drift stops packaging. Both archives' identical `BUILD.json` SHA256 inventory covers the complete generated notices file.

### Original notices absent from npm tarballs

Several upstream npm distributions omit their repository license files. The original notices in [`licenses/npm/`](licenses/npm/) are copied without modification from immutable upstream commits, and their URLs and SHA256 values are recorded in the inventory:

- **@nextcloud/vue 9.15.0:** npm registry `gitHead` `09553f5f4297b336e63f6f50b5b0219471444da9`; original `LICENSES` files and `REUSE.toml` preserve the upstream license and attribution information. These include supplementary licenses for upstream source assets/documentation, not a relicensing of this app.
- **@nextcloud/event-bus 3.3.3:** registry `gitHead` `4dfdb6fd5a84a33a071ff1220cb4a35a581602f2`; original GPL text and `REUSE.toml`.
- **@nodable/entities 3.1.0:** registry `gitHead` `ac48e7ea591da372be023a481875c747535812b3`; original MIT license.
- **blurhash 2.0.5:** upstream version-bump commit `cb151cab5b7d9cd3eef624e12e30381c6d292f0d`, whose `TypeScript/package.json` declares 2.0.5; original repository `License.md`.
- **Embedded @mdi/js 7.4.47:** version identified in Nextcloud Vue's distributed `mdi.mjs.map`; original Pictogrammers notice from registry `gitHead` `47d99c7b945bd5c080d9bc9acb4d1c6bc38ef06c`, paired with the original Apache 2.0 text. This code is already embedded upstream and therefore cannot be discovered from this app's npm runtime dependency edges alone.

For `@tokenizer/token`, `agent-base`, `data-uri-to-buffer` and `https-proxy-agent`, the full original MIT notice is embedded in the installed `README.md`; those hash-pinned original files are included. No new license text is inferred for these packages.

### Explicit exceptions

**passwords-client:** The existing pinned package has no separate license file in the inspected installation. Its metadata declares ISC and names Marius Wieschollek. Precisely this version retains the project's existing reconstructed standard ISC notice, explicitly labelled **not an original upstream license file**. A changed version, license or expected author stops packaging.

**byte-length 1.0.2:** Its package metadata declares MIT, but neither the inspected tarball nor its exact registry source commit contains the original license text. The inventory marks it **`unbundled-only`**. It is a transitive dependency of code that is not used by this UI. Packaging fails if any module from that package contributes to the emitted application. Its source may only be distributed after the original notice has been resolved and reviewed; a license is not fabricated.

## Distribution boundaries

The generated application consists of one bundled ES module and one CSS asset, plus the fixed PHP/template/icon/metadata/notice files. It loads no third-party JavaScript or styles from a CDN, and Node.js/npm are not required on the Nextcloud server. Build tools, `node_modules`, sourcemaps, development fixtures and the notice-source staging directories are not shipped in either runtime archive. The 1.1.2 dependency and packaging work does not update the npm dependency versions.

Nextcloud and Nextcloud Passwords remain external server dependencies. Their names describe compatibility and do not imply endorsement. Review the inventory, original notices and upstream embedded code when updating dependencies; automated graph and hash checks do not establish the authorship of every transitive source file.

## Source access for the development bundle

Use the source commit recorded in BUILD.json at https://github.com/RamonP12/nextcloud-passwords-otp-extension with its package-lock.json and build scripts. The following GPL/AGPL dependencies contributed modules to the reviewed 1.3.1-dev build. Source links use the npm registry gitHead for the version whose dist.integrity matched the locked package. Recheck availability and completeness when distributing the final artifact.

- [@nextcloud/auth 2.6.0](https://github.com/nextcloud-libraries/nextcloud-auth/tree/717ddcce47fb04bbdb0f97a613ee6e0770a36c0d)
- [@nextcloud/axios 2.6.0](https://github.com/nextcloud-libraries/nextcloud-axios/tree/06dfd2b1c7ed4d2d30fd313b9af8fe8c8bf5be76)
- [@nextcloud/browser-storage 0.5.0](https://github.com/nextcloud-libraries/nextcloud-browser-storage/tree/71e01103cca5ee488e137a6cd3f91c33c1dcbbb0)
- [@nextcloud/capabilities 1.2.1](https://github.com/nextcloud-libraries/nextcloud-capabilities/tree/e0c129322cd00450bde9fc79f8a8bd0b776d6c03)
- [@nextcloud/event-bus 3.3.3](https://github.com/nextcloud/nextcloud-event-bus/tree/4dfdb6fd5a84a33a071ff1220cb4a35a581602f2)
- [@nextcloud/initial-state 3.0.0](https://github.com/nextcloud-libraries/nextcloud-initial-state/tree/e2be97d23e826b5b1293df3ccaec1d56825a49a8)
- [@nextcloud/l10n 3.4.1](https://github.com/nextcloud-libraries/nextcloud-l10n/tree/6336e99692d7ff7cd449fc0229039c8148cc3748)
- [@nextcloud/logger 3.0.3](https://github.com/nextcloud-libraries/nextcloud-logger/tree/193721b95de54ee49713d92e3eee1bca480d9ad4)
- [@nextcloud/router 3.2.0](https://github.com/nextcloud-libraries/nextcloud-router/tree/b4de7f8968fd462c820859ec625315666eb44cf3)
- [@nextcloud/vue 9.15.0](https://github.com/nextcloud-libraries/nextcloud-vue/tree/09553f5f4297b336e63f6f50b5b0219471444da9)

The [passwords-client source revision](https://git.mdns.eu/nextcloud/passwords-client/-/tree/a5c428e110dd0bc678947a503efd53297e79571e) for 1.0.0-beta.6167 was compared with the installed npm package. Their src/ trees matched byte for byte. The source archive also lacks a separate ISC notice. The attribution exception above remains open pending upstream confirmation.
