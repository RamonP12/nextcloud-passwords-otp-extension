"""Compiled OTP pages in the same browser context, using native Web Locks."""
import json
import time
from urllib.parse import urlparse

from playwright.sync_api import expect
from desktop import Fixture, ORIGIN, PAGE, accessibility, no_overflow

STATUS = '#passwords-otp-ap1-status'
RELOAD = '#passwords-otp-ap1-reload'
CODE = '.passwords-otp-ap3__code'


def extra_tab(f, init=''):
    page = f.context.new_page()
    calls = []
    page.on('pageerror', lambda error: f.errors.append(str(error)))
    page.on('request', lambda req: calls.append(urlparse(req.url).path)
            if req.resource_type in ('xhr', 'fetch') else None)
    page.add_init_script(f.init_script + init)
    page.route('**/*', f.route)
    page.goto(ORIGIN + PAGE)
    return page, calls


def blocked(page, calls, english=False):
    expect(page.locator(STATUS)).to_contain_text('OTP app already open' if english else 'OTP-App bereits geöffnet')
    expect(page.locator(RELOAD)).to_have_accessible_name('Try again' if english else 'Erneut versuchen')
    expect(page.locator('#passwords-otp-app input, [data-otp-protected], ' + CODE)).to_have_count(0)
    assert calls == [], calls
    assert page.evaluate('navigator.locks.query().then(s => s.pending.length)') == 0


def run_cases(browser, passed):
    f = Fixture(browser)
    try:
        second, calls = extra_tab(f)
        original = f.html
        f.html = original.replace('<html lang="de"', '<html lang="en"')
        third, other = extra_tab(f)
        f.html = original
        blocked(second, calls)
        blocked(third, other, english=True)
        second.set_viewport_size({'width': 320, 'height': 640})
        no_overflow(second)
        accessibility(second)
        f.page.locator('#passwords-otp-ap1-lock').click()
        expect(f.page.locator(STATUS)).to_contain_text('Tresor gesperrt')
        with second.expect_navigation():
            second.locator(RELOAD).press('Enter')
        blocked(second, calls)
        f.page.reload()
        expect(f.page.locator(CODE)).to_be_visible()
        blocked(second, calls)
        f.page.close()
        second.wait_for_function('async () => (await navigator.locks.query()).held.length === 0')
        second.bring_to_front()
        blocked(second, calls)
        blocked(third, other, english=True)
        second.locator(RELOAD).click()
        expect(second.locator(CODE)).to_have_text('••••••')
        assert calls[0].endswith('/session-status')
        for suffix in ['/bootstrap', '/session/open', '/password/list']:
            assert sum(path.endswith(suffix) for path in calls) == 1, calls
        blocked(third, other, english=True)
        assert not f.errors and not f.unexpected
    finally:
        f.context.close()
    passed('one-owner-manual-lock-reload-close-explicit-retry-de-en')

    f = Fixture(browser, auth=True)
    try:
        second, calls = extra_tab(f)
        blocked(second, calls)
        # A separate browser profile must still be able to open the app.
        independent = Fixture(browser)
        independent.close()
        f.page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        f.page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))")
        expect(f.page.locator(STATUS)).to_contain_text('Sitzung beendet')
        second.locator(RELOAD).click()
        expect(second.locator(STATUS)).to_contain_text('Authentifizierung erforderlich')
        assert not any(path.endswith('/password/list') for path in calls)
        expect(f.page.locator('input[data-otp-secret]')).to_have_count(0)
    finally:
        f.close()
    passed('one-owner-before-unlock-isolated-profile-and-locked-history-return')

    f = Fixture(browser)
    try:
        page, calls = extra_tab(f, 'Object.defineProperty(navigator, "locks", {value: undefined})')
        expect(page.locator(STATUS)).to_contain_text('Web Locks')
        expect(page.locator(RELOAD)).to_have_accessible_name('Seite neu laden')
        expect(page.locator(CODE)).to_have_count(0)
        assert calls == []
        expect(f.page.locator(CODE)).to_be_visible()
    finally:
        f.close()
    passed('missing-web-locks-fails-before-session-or-credentials')

    for reason in ['logout', 'identity']:
        f = Fixture(browser)
        try:
            page, calls = extra_tab(f)
            blocked(page, calls)
            f.page.close()
            if reason == 'logout':
                f.active = False
            else:
                page.route('**/session-status', lambda route: route.fulfill(
                    content_type='application/json', body=json.dumps({'authenticated': True, 'sessionFingerprint': 'b'*64})))
            page.locator(RELOAD).click()
            expect(page.locator('#passwords-otp-diagnostic code')).to_contain_text(
                'unauthenticated' if reason == 'logout' else 'identity')
            assert len(calls) == 1 and calls[0].endswith('/session-status'), calls
            expect(page.locator(CODE)).to_have_count(0)
            assert not f.errors and not f.unexpected
        finally:
            f.context.close()
        passed('one-owner-retry-rechecks-' + reason)

    f = Fixture(browser)
    try:
        contenders = [extra_tab(f), extra_tab(f)]
        for page, calls in contenders:
            blocked(page, calls)
        f.page.close()
        # Release both compiled bundles together. Either page may win.
        held = []
        for page, _ in contenders:
            page.route('**/app-131-dev.mjs', lambda route: held.append(route))
            page.reload(wait_until='commit')
        deadline = time.monotonic() + 5
        while len(held) < 2 and time.monotonic() < deadline:
            contenders[0][0].wait_for_timeout(10)
        assert len(held) == 2, 'Both scripts must be held before either can start'
        for route in held:
            f.route(route)
        winners = 0
        for page, calls in contenders:
            expect(page.locator(CODE + ', ' + RELOAD)).to_be_visible()
            if page.locator(CODE).count():
                winners += 1
                assert sum(path.endswith('/bootstrap') for path in calls) == 1
            else:
                blocked(page, calls)
        assert winners == 1 and not f.errors and not f.unexpected
    finally:
        f.context.close()
    passed('one-owner-concurrent-start-single-bootstrap')
