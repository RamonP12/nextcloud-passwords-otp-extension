"""Synthetic provisioning data and failed session proofs in the compiled app."""
import json
from playwright.sync_api import expect
from desktop import Fixture, NEW_SECRET, SECRET, accessibility, no_overflow


def run_cases(browser, passed):
    f = Fixture(browser, width=640, locale='en-US', expected_language='en')
    try:
        page = f.page
        f.open()
        page.locator('#passwords-otp-import-toggle').click()
        link = page.locator('#passwords-otp-import-link')
        review = page.locator('#passwords-otp-import-review')
        save = page.locator('#passwords-otp-ap12-save')
        summary = page.locator('#passwords-otp-import-summary')
        expect(link).to_have_attribute('type', 'password')
        expect(save).to_be_disabled()
        before = list(f.calls)
        uri = 'otpauth://totp/Example%3Aalice%2B1?algorithm=SHA512&digits=8&period=45&secret='
        link.fill(uri + NEW_SECRET + '&issuer=Other')
        review.click()
        expect(page.get_by_role('dialog')).to_contain_text('invalid or unsupported')
        expect(link).to_have_value('')
        link.fill(uri + SECRET)
        review.click()
        expect(summary).to_contain_text('80 bits')
        confirmations = page.get_by_role('checkbox')
        expect(confirmations).to_have_count(2)
        confirmations.first.press('Space')
        expect(save).to_be_disabled()
        confirmations.last.press('Space')
        expect(save).to_be_enabled()
        assert f.calls == before
        page.evaluate("""() => {
            for (const value of [true, false]) {
                Object.defineProperty(document, 'hidden', {value, configurable: true});
                document.dispatchEvent(new Event('visibilitychange'));
            }
        }""")
        expect(link).to_have_value('')
        expect(summary).to_have_count(0)
        expect(save).to_be_disabled()
        link.fill(uri + NEW_SECRET)
        link.press('Enter')
        expect(summary).to_have_count(0)
        review.click()
        expect(summary).to_be_focused()
        for fragment in ['Example', 'alice+1', 'SHA-512', '8 digits', '45 seconds']:
            expect(summary).to_contain_text(fragment)
        assert NEW_SECRET not in page.get_by_role('dialog').inner_html()
        expect(confirmations).to_have_count(1)
        expect(confirmations).not_to_be_checked()
        page.locator('#passwords-otp-ap12-password').fill('SYNTHETIC-ONLY')
        page.locator('#passwords-otp-ap12-dialog form').evaluate('(form) => form.requestSubmit()')
        assert f.created == 0
        no_overflow(page)
        accessibility(page)
        confirmations.press('Space')
        f.save()
        expect(page.get_by_role('dialog')).to_have_count(0)
        assert f.created == 1
        entry = f.records[-1]
        assert 'otpauth:' not in json.dumps(entry)
        assert json.loads(json.loads(entry['customFields'])[0]['value']) == {
            'issuer': 'Example', 'accountName': 'alice+1', 'secret': NEW_SECRET, 'type': 'totp',
            'algorithm': 'sha512', 'digits': 8, 'period': 45}
        expect(page.locator('.passwords-otp-ap3__code').last).to_have_text('••••••••')
    finally:
        f.close()
    passed('local-link-validation-review-consent-tab-switch-and-create')

    for stage in ['focus', 'save']:
        f = Fixture(browser)
        try:
            page = f.page
            if stage == 'save':
                f.open()
                f.fill()

            def reject_check(route):
                if stage == 'save' and not f.created:
                    route.fallback()
                else:
                    route.fulfill(status=200, json={'authenticated': True, 'sessionFingerprint': 'b' * 64,
                                                   'message': 'PRIVATE-DETAIL'})

            page.route('**/session-status', reject_check)
            if stage == 'save':
                f.save()
            else:
                page.evaluate("window.dispatchEvent(new Event('focus'))")
            status = page.locator('#passwords-otp-ap1-status')
            expect(status).to_contain_text('stimmt nicht mit der ursprünglichen überein')
            if stage == 'save':
                expect(status).to_contain_text('unklar')
            expect(page.locator('.passwords-otp-ap3__code')).to_have_count(0)
            details = page.locator('#passwords-otp-diagnostic')
            expect(details.locator('code')).not_to_be_visible()
            details.locator('summary').click()
            expect(details.locator('code')).to_have_text(f'session-status / {stage} / identity / HTTP 200')
            for private in ['PRIVATE-DETAIL', 'b' * 64, 'fixture.invalid', NEW_SECRET, 'SYNTHETIC-TOKEN']:
                assert private not in page.locator('#passwords-otp-app').inner_text()
            assert f.created == int(stage == 'save')
            assert not page.evaluate('__copied')
        finally:
            f.close()
        passed('session-diagnostic-' + stage)

    for status, body, reason, text in [
        (401, {'authenticated': False}, 'unauthenticated', 'no longer confirms your login'),
        (403, {'status': 'denied'}, 'denied', 'Access to the session check was denied'),
        (503, {'status': 'unavailable'}, 'server', 'server reported an error'),
    ]:
        f = Fixture(browser, locale='en-US', expected_language='en')
        try:
            page = f.page
            requests = []

            def session_response(route):
                requests.append(route.request.method)
                route.fulfill(status=status, json=body)

            page.route('**/session-status', session_response)
            # Both focus events precede the first HTTP response.
            page.evaluate('''double => {
                window.dispatchEvent(new Event('focus'));
                if (double) window.dispatchEvent(new Event('focus'));
            }''', status == 401)
            expect(page.locator('#passwords-otp-ap1-status')).to_contain_text(text)
            expect(page.locator('#passwords-otp-diagnostic code')).to_have_text(
                f'session-status / focus / {reason} / HTTP {status}')
            expect(page.locator('#passwords-otp-ap2-section')).to_have_count(0)
            assert requests == ['GET'] and not page.evaluate('__copied') and f.created == 0
        finally:
            f.close()
        passed('session-proof-' + reason)
