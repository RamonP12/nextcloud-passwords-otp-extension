# Manual AIO first-install tooling

**Already running OTP 1.2.0?** See the [manual upgrade guidance for 1.3.0](RELEASE_1.3.0.md#compatibility-and-upgrade).

For earlier versions, follow the [manual 1.1.4 → 1.2.0 upgrade](VALIDATION_1.2.0.md#app-only-upgrade-procedure)
with the compiled TAR.GZ. The [previous procedure](VALIDATION_1.1.4.md)
covers 1.1.3 → 1.1.4.

## Scope for v1.3.0

Evaluate the ZIP installer on a **disposable AIO/PostgreSQL instance without OTP**.
It defaults to Nextcloud **35.0.2** and requires PHP 8.3–8.5, Passwords
**2026.11.20** installed and enabled, a writable persistent `custom_apps`
volume, a local Docker engine, Python 3.10+ and an existing group for this pilot.
The [earlier 1.1.4 → 1.2.0 production upgrade](VALIDATION_1.2.0.md) used a different procedure on
Nextcloud 35.0.3.2. Live first-install verification on the full AIO stack is open.

**No production upgrade path is introduced by this tool.** It rejects existing
OTP files or registration. Rollback requires an installation recorded by this
tool. The unsigned package carries `production_approved=false`. The legacy
`--accept-unapproved-rc` flag acknowledges that status.

## 1. Verify backup, release files and environment

Confirm a restorable AIO backup, including PostgreSQL and the application volume.
Obtain `scripts/aio_install.py` and `scripts/release.py` from the
[pinned v1.3.0 tag](https://github.com/RamonP12/nextcloud-passwords-otp-extension/tree/v1.3.0/scripts)
at `fabeadce116b2ed90f1935cc0c68a1b15fdc2be1`.
Use the corresponding source tag for earlier archives.
Follow [Installation](INSTALLATION.md#current-github-release-130) to verify
the ZIP and manifest. Keep the ZIP and both scripts together in a private
directory on the AIO host. Restrict their permissions to the owner.

Run the commands below in the same shell. Pass the verified ZIP to
`--inspect` so the standalone scripts can read the Passwords version policy
from the package.

```sh
OTP_SHA='8ba981f62d8b17ca12b16bb513209e1fa590b2ec357aab972b8f7727da54be99'
sudo python3 aio_install.py --inspect \
  --package ./passwords_otp-1.3.0.zip \
  --sha256 "$OTP_SHA"
```

Proceed only after `AIO_INSPECT_PASS`. Stop if the image, Nextcloud, Passwords,
PHP, PostgreSQL or storage configuration differs from the intended test setup.

## 2. Check the group and perform preflight

Replace `otp-pilot` below with the **exact existing Nextcloud group ID**. This does not create a group.

```sh
sudo docker exec -u www-data nextcloud-aio-nextcloud \
  php /var/www/html/occ group:info 'otp-pilot' --output=json

sudo python3 aio_install.py --preflight \
  --package ./passwords_otp-1.3.0.zip \
  --sha256 "$OTP_SHA" \
  --group 'otp-pilot'
```

Confirm `AIO_PREFLIGHT_PASS` and scope `otp-pilot`. Preflight does not change Nextcloud app data but writes an installer receipt under `/var/lib/passwords-otp-aio-installer/`. A missing group causes a **STOP**, never a global-access fallback.

## 3. Explicit first-time install

Read the receipt, verify the backup and review the [WebUI token residual risk](SECURITY_REVIEW.md) before installing. The tool requires these acknowledgement flags on the disposable AIO host as well:

```sh
sudo python3 aio_install.py --install \
  --package ./passwords_otp-1.3.0.zip \
  --sha256 "$OTP_SHA" \
  --group 'otp-pilot' \
  --confirm-production \
  --ack-aio-backup \
  --accept-unapproved-rc \
  --accept-browser-token-risk
```

Look for `AIO_INSTALL_PASS: 1.3.0`. The installer stages only `passwords_otp` in the persistent `custom_apps` volume, checks file hashes, enables the app through `occ` and verifies group scope. No SQL patch or container restart is intended.

If it prints `STOP`, inspect the transaction journal and effective app registration before retrying.

## 4. Independent verification and browser acceptance

```sh
sudo python3 aio_install.py --verify \
  --package ./passwords_otp-1.3.0.zip \
  --sha256 "$OTP_SHA"

sudo docker exec -u www-data nextcloud-aio-nextcloud \
  php /var/www/html/occ config:app:get passwords_otp enabled
```

Check for `AIO_VERIFY_PASS` and a group-scoped JSON value such as `["otp-pilot"]`. The value `yes` indicates global enablement and is unacceptable unless `--all-users` was explicitly requested and approved.

Use two distinct real browser sessions: one authorized member of `otp-pilot`, one user **outside** the group. With *synthetic* entries check TOTP display and copy, shared entries, CSE challenge, new record creation, logout and expiration. Do not paste real secrets or full request bodies in public Issues.

## 5. Rollback / emergency disable

Retain the exact installed ZIP, corresponding source commit, checksum, scripts and state receipts. Normal rollback refuses identity or file drift. It disables OTP and moves its files aside. App registration data may remain.

```sh
sudo python3 aio_install.py --rollback \
  --package ./passwords_otp-1.3.0.zip \
  --sha256 "$OTP_SHA" \
  --confirm-production \
  --ack-aio-backup
```

After an AIO update, `--allow-aio-update-for-rollback` permits only an *explicitly confirmed* emergency disable of the exact app installation recorded by this tool. It verifies receipt, unchanged app files, registration and persistent volume, **but it does not restore the database**. Use the independent AIO backup if identity or state is uncertain.

## Earlier releases

- For `passwords_otp-1.1.3.zip`, use the [v1.1.3-tagged AIO procedure](https://github.com/RamonP12/nextcloud-passwords-otp-extension/blob/v1.1.3/docs/AIO_MANUAL_INSTALL.md).
- For `passwords_otp-1.0.0.zip`, use the [v1.0.0-tagged AIO procedure](https://github.com/RamonP12/nextcloud-passwords-otp-extension/blob/v1.0.0/docs/AIO_MANUAL_INSTALL.md).
