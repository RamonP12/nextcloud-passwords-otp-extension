# User guide

The app appears as **Passwords OTP Generator** in Nextcloud navigation and on the administrator’s Apps page. The icon is a shield with a diagonal key cut-out. Published version 1.1.2 appears as **Passwort OTP Code Generator**. If the Apps page still shows the old shield after an update, see the [icon cache workaround](VALIDATION_1.1.3.md#apps-administration-icon-cache).

## Interface language

In 1.3.1-dev the app follows your Nextcloud language, including any language enforced by your administrator. German regional variants use German. All other languages use English. Reload after changing your language.

In releases 1.1.4 through 1.3.0, the app uses the first supported language in your browser preferences. For example, German (Switzerland) selects German, and French with no other supported preference selects English. Put your preferred supported language first in the browser, then reload the page or reopen the app. The Nextcloud menu can use a different language set by your account or administrator.

The steps below show the published German labels. In English, use **Search TOTP accounts**, **Copy code**, **Add a new OTP entry**, **Save OTP** and **Cancel**. See [localization](LOCALIZATION.md) for details.

## Required Passwords app

Users need access to both apps. Published 1.1.3 requires Passwords **2026.11.20** and can require explicit OTP reactivation after restoring Passwords. From 1.1.4 onwards, dependency loss blocks access at runtime. Once a compatible Passwords installation returns, reload the OTP page. [Dependency lifecycle](DEPENDENCY_LIFECYCLE.md)

The interface cannot revoke a code already copied to another application. Normal session/window checks remain active. See [dependency lifecycle](DEPENDENCY_LIFECYCLE.md) for detection timing and administrator recovery.

## One active OTP tab

**Since 1.3.0.** Open the OTP app once per Nextcloud installation in your browser profile. A second tab or window shows **OTP-App bereits geöffnet** (**OTP app already open**). It loads no accounts and cannot unlock the vault. Other Nextcloud apps remain available.

- To keep working, switch to the first OTP tab. Check other browser windows if you cannot find it.
- To move to this tab, close the first one or navigate away from the OTP app there. Choose **Erneut versuchen** (**Try again**) here. The page reloads, checks your current Nextcloud login and requests any required vault authentication. A blocked page never takes over automatically when the first tab closes.
- Switching tabs, locking the vault and reaching its inactivity timeout all keep the first tab reserved. If the browser discards that page, it must compete for the reservation again when reloaded.

Open the app over HTTPS in a browser that allows Web Locks. If the browser cannot reserve a tab, the vault stays closed. Other browser profiles, private sessions, devices and separate server addresses have independent reservations. Sign out of Nextcloud on shared devices.

## View and copy codes

1. Sign in to Nextcloud and open the OTP app.
2. If requested, complete the Passwords master-passphrase/CSE or supported secondary-factor challenge. A wrong master passphrase can be corrected without resubmitting other operations.
3. Find the account in the valid TOTP list. It can contain your own Passwords entries and entries shared with you through the original app.
4. Click the code field or activate **Code kopieren** for that account. Both controls support Tab, Enter and Space. In 1.1.2, use **Code kopieren**. Enter the copied code promptly in the service requesting it.
5. Use **TOTP-Konten durchsuchen** to filter accounts; clear the search to restore the list. Searching does not discard accounts or reset their valid codes.

Codes start masked. Click the dots to copy the real code without displaying it. Choose **Anzeigen** (**Show**) to reveal one code, or **Verbergen** (**Hide**) to conceal it again. Showing another code hides the previous one. The app also conceals it when the window loses focus, the row is filtered out, a new code period begins, the creation dialog opens or revalidation starts.

Copying and revealing are temporarily unavailable during verification and in the final 2.5 seconds of a code period. After verification, use a fresh click or keypress. A failed clipboard request is reported. Leading zeroes are preserved.

The example below shows the earlier 1.1.3 interface. From 1.2.0 onwards, you see dots in place of the digits until you choose **Show**.

![Version 1.1.3 showing a clickable code and the separate copy button in a synthetic Nextcloud fixture](images/vue-1.1.3-light.png)

Codes change according to each account's configured period. Incorrect device time can prevent verification. HOTP and invalid or unsupported configurations do not produce TOTP codes; the interface explains omitted records when applicable.

## Lock the vault

Choose **Tresor sperren** (**Lock vault**) in the toolbar or the new-entry dialog. This clears codes, local keys and unsaved form data in this tab immediately. The app also attempts to close its Passwords API session. If a save was underway, check Passwords for the entry before trying again.

Use **Seite neu laden** (**Reload page**) to start a fresh session. Nextcloud stays signed in. Whether another challenge is required depends on your Passwords configuration. Sign out of Nextcloud before leaving a shared device. Locking cannot recall codes from the clipboard or another application.

## Refresh shared accounts

Choose **Konten aktualisieren** (**Refresh accounts**) to check the latest Passwords entries immediately. The app keeps the current search. Clear the search if you cannot see a new account.

While the vault is visible, the app requests the list every 60 seconds. After at least 30 seconds in a hidden tab it requests the list again before showing codes. Codes and copying are unavailable during the check. A successful check removes entries that Passwords no longer returns. If the check fails, the vault locks. Reload the page to sign in again.

Removing a share cannot invalidate a setup secret someone already copied. If the former recipient must lose access, replace the TOTP secret at the service that accepts the codes and update the Passwords entry.

## Create a new OTP entry

Choose **Neues OTP Passwort hinzufügen**. The app checks access before opening the dialog. Supply a title, the service account's password and its **Base32 TOTP setup secret**. A username is optional. This password is not the Nextcloud master passphrase.

Manual creation uses **SHA-1, six digits and a 30-second period**. Check these settings against the service before saving. Use the exact setup key supplied by the service. Ask the service for a longer key if possible. Adding characters yourself changes the codes.

The app checks the decoded key length. Existing entries remain readable from 40 bits. The following rules apply to new entries.

| Key length | Effect |
| --- | --- |
| Below 80 bits | Saving is blocked. |
| 80–127 bits | Read the warning and explicitly accept the short key before saving. Changing or clearing the key resets the confirmation. |
| 128–159 bits | Saving is allowed with a recommendation to use 160 bits. |
| 160 bits or more | No length warning. |

Choose **OTP speichern** to confirm. Pressing Enter in an input field does not create an entry; keyboard activation of the save button still works. **Abbrechen** or Escape closes an idle dialog and clears the secret fields. While a save is in progress, cancellation and repeated submission are disabled. You can still lock the vault. On completion the new record is stored together with your other passwords in the original Passwords app. Use the Passwords app to edit, delete or share it with other Nextcloud users.

Switching tabs clears the password and OTP secret in the open dialog. The title and username stay filled. The app shows a message so you know to re-enter the cleared fields.

If the interface reports an uncertain save result, verify the original Passwords records before attempting another create operation. The app blocks a blind retry because the first request might already have been stored.

### Import a QR code

**Since 1.3.0.** Use the setup code from the service you are adding. The image contains the secret key. Keep it out of shared folders and support requests. Screenshot tools and clipboard managers can save or sync a copy.

1. Crop the image to one QR code, leaving a small clear border. In the new-entry dialog, choose **QR-Code importieren** (**Import QR code**).
2. Paste the image in the highlighted area with **Ctrl+V** or **⌘+V**, drop an image file there, or choose **Bild auswählen** (**Choose image**). Use a still PNG, JPEG or WebP up to 8 MiB, 16 megapixels and 8192 pixels per side.
3. Check the issuer, account, algorithm, digits, period and key length against the service. The browser reads the image locally. The app does not upload the image, open links, request camera access or read clipboard contents in the background.
4. Confirm the settings and any separate short-key warning. Enter the service password and choose **OTP speichern** (**Save OTP**). Only this step creates a Passwords entry. Delete the screenshot and remove it from clipboard history afterwards.

Replacing the image, changing input methods or switching tabs clears the sensitive fields and confirmation. A late result cannot restore a cancelled import. If the code is unreadable or several codes are detected, use a clearer crop or [import the setup link](#import-a-totp-link). Both methods accept the same single-account TOTP settings. The app cannot verify who issued the code.

### Import a TOTP link

**Since 1.3.0.** A setup link contains the key that generates your codes. Use a link from the service you are setting up. Keep it out of support requests and screenshots.

1. In the new-entry dialog, choose **TOTP-Link importieren** (**Import TOTP link**). Switching input methods clears any password and secret already entered.
2. Paste a single `otpauth://totp/` link and select **Link prüfen** (**Review link**). The app parses the link locally and clears the input. This step sends no import data and creates no entry.
3. Check the issuer, account, TOTP algorithm, digits, period and key length against the service. The key stays hidden. The issuer becomes the entry title, or the account name if the issuer is missing. The account name becomes the username.
4. Confirm the settings, acknowledge a short key separately if prompted, enter the service password and choose **Save OTP**. The usual Passwords settings govern storage and encryption. A tab switch clears the link, preview, confirmations and password. Paste the link again to restart.

The importer supports the [Key URI format](https://github.com/google/google-authenticator/wiki/Key-Uri-Format) for TOTP with SHA-1, SHA-256 or SHA-512 and six or eight digits. Omitted settings default to SHA-1, six digits and 30 seconds. Periods must be whole seconds from 3 to 2,147,483,647 because the last 2.5 seconds are reserved for expiry protection. The app rejects conflicting issuers, duplicate or unknown parameters, invalid keys, HOTP and multi-account exports.

## Session and keyboard behavior

OTP reads the Passwords inactivity duration and keepalive mode from the API
when the vault opens. Reload OTP to apply a setting changed in Passwords.

**Published 1.3.0:** the default duration is 600 seconds and always keep alive
disables the local timer.

**Unreleased 1.3.1-dev:** the local inactivity limit is always at most five
minutes (300 seconds). A valid shorter Passwords duration still applies. This
allows time to unlock, copy a code and continue to the service. Reopen the
vault after remaining inactive for the configured interval.

| Passwords mode | 1.3.1-dev OTP behavior |
| --- | --- |
| Explicit always keep alive (0) | Local timer remains active. Trusted keyboard, pointer and form input in OTP extend the deadline. |
| Keep alive on activity (1) or no explicit mode | Trusted keyboard, pointer and form input in OTP extend the deadline. |
| Keep alive only on requests (2) | Only user actions that require a Passwords request, such as opening or saving the new-entry form, extend the deadline. |

Periodic Nextcloud login checks and automatic account refreshes never extend
the local OTP deadline. A manual refresh counts as a user request. When the vault locks, the app clears
codes and form secrets. Reload to open a fresh vault session. If the lock
occurred during a save, check Passwords for the entry before trying again.
[Passwords keepalive modes in upstream source](https://git.mdns.eu/nextcloud/passwords/-/blob/2026.11.0/src/js/Manager/KeepAliveManager.js)

The app checks login validity before new mandatory time windows and when returning to the page. Leaving or hiding the page clears displayed codes and secret inputs; focus restoration requires appropriate verification before codes are shown again. Navigating away and returning through browser history can require a reload and fresh vault authentication.

Keyboard focus follows the active form/dialog and returns to the opener when an idle create dialog closes. Errors distinguish authentication, validation, rate-limit and clipboard problems. If Nextcloud or the Passwords API session expires, reload or sign in as prompted. Signing out cannot revoke a code that has already been copied.

### Window and tab changes

In **1.3.0**, switching to another window pauses codes immediately. The OTP window shows **Pausiert** (**Paused**). Returning starts a fresh check. Codes return masked and copying requires a new action. An unfinished form stays intact while the window remains visible.

Switching tabs or minimizing the browser can hide the page. When the browser reports a hidden or frozen page, the app also clears password, verification code, setup key and import fields. The new entry's title and username stay available. A hidden interval of 30 seconds or more triggers a list refresh before codes return. Shorter intervals still require a fresh session check.

After a suspension, the app checks the inactivity deadline before allowing further use. If the deadline has passed, reload to unlock the vault again. A check cannot extend an expired code period.

### Understand a session check failure

In **1.2.0**, an incomplete check can produce the same message as a rejected login. See [finding F in the release notes](RELEASE_1.2.0.md#verification-scope).

In **1.3.0**, a connection failure or a timeout can trigger one more check of your Nextcloud session. The app waits 250 milliseconds before trying again. Each attempt has a five-second time limit. Keep the tab visible. Codes stay hidden and copying stays disabled until verification succeeds. You must click again to copy a code.

The vault locks if the second attempt fails. A rejected login, a changed session, denied access or another HTTP error ends the current check immediately. The app never repeats a save. The message and support details describe the final failure. A connection problem or unavailable Passwords app leaves your Nextcloud login status unknown.

| Check result | What to do |
| --- | --- |
| Login no longer confirmed or session changed | Check the signed-in account and sign in again if needed. |
| Connection failure or timeout | Check connectivity and reload when Nextcloud responds. |
| Server error or request limit | Wait before reloading. If HTTP 503 persists, ask the administrator to check Passwords availability. |
| Access denied | Check that your account still has access to Passwords. |
| Unexpected response | Reload. If the issue persists, contact the administrator. |

Expand **Technische Details zur Sitzungsprüfung** (**Session check details**) to select the support line. For example, `session-status / focus / server / HTTP 503` means the server returned 503 when the window regained focus. Only the check stage, reason and available HTTP status appear there. The app neither stores nor sends this line. It disappears on navigation or reload. If a save might already have reached Passwords, check for the entry before attempting another save.

Use a trusted browser. Browser extensions and clipboard history can retain sensitive data. Never place a real OTP setup secret, master passphrase, token or cookie in a bug report. See [Security review](SECURITY_REVIEW.md) for the unchanged architecture and threat boundaries.
