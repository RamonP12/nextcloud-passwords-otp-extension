"""Network interruptions in the compiled UI. Only session-status may repeat."""
from playwright.sync_api import expect
from desktop import Fixture, TIME, fixture_code


def run_cases(browser, passed):
    f = Fixture(browser)
    try:
        page = f.page
        code = page.locator('.passwords-otp-ap3__code')
        copy = page.locator('.passwords-otp-ap3__copy')
        reveal = page.locator('.passwords-otp-reveal')
        reveal.click()
        expect(code).to_have_text(fixture_code())
        requests = []
        page.route('**/session-status', lambda route: requests.append(route))
        with page.expect_request('**/session-status'):
            page.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(code).to_have_text('—')
        with page.expect_request('**/session-status'):
            requests[0].abort('failed')
        expect(code).to_have_text('—')
        for button in (code, copy, reveal):
            expect(button).to_be_disabled()
            button.click(force=True)
        assert page.evaluate('__copied') == []
        assert [r.request.method for r in requests] == ['GET', 'GET']
        f.route(requests[1])
        expect(code).to_have_text('••••••')
        assert page.evaluate('__copied') == []
        copy.click()
        assert page.evaluate('__copied') == [fixture_code()]
        assert len(requests) == 2
    finally:
        f.close()
    passed('focus-retry-requires-new-copy-and-keeps-digits-hidden')

    f = Fixture(browser)
    try:
        page = f.page
        code = page.locator('.passwords-otp-ap3__code')
        requests = []
        page.route('**/session-status', lambda route: requests.append(route))
        with page.expect_request('**/session-status'):
            page.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(code).to_be_disabled()
        with page.expect_request('**/session-status'):
            requests[0].abort('failed')
        page.evaluate('__otpTestTime += 30000')
        # The successful retry belongs to the previous time window.
        with page.expect_request('**/session-status'):
            f.route(requests[1])
        expect(code).to_have_text('—')
        expect(code).to_be_disabled()
        f.route(requests[2])
        expect(code).to_be_enabled()
        code.click()
        assert len(requests) == 3 and page.evaluate('__copied') == [fixture_code(TIME + 30000)]
    finally:
        f.close()
    passed('retry-cannot-authorize-the-following-code-period')

    for outcome in ['network', 'identity']:
        f = Fixture(browser)
        try:
            page = f.page
            methods = []

            def fail(route):
                methods.append(route.request.method)
                if len(methods) == 1 or outcome == 'network':
                    route.abort('failed')
                else:
                    route.fulfill(json={'authenticated': True, 'sessionFingerprint': 'b' * 64})

            page.route('**/session-status', fail)
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            suffix = 'identity / HTTP 200' if outcome == 'identity' else 'network'
            expect(page.locator('#passwords-otp-diagnostic code')).to_have_text('session-status / focus / ' + suffix)
            expect(page.locator('.passwords-otp-ap3__code')).to_have_count(0)
            assert methods == ['GET', 'GET'] and page.evaluate('__copied') == []
        finally:
            f.close()
        passed('focus-retry-locks-on-' + outcome)

    for after_post, recover in [(False, False), (True, False), (True, True)]:
        f = Fixture(browser)
        try:
            page = f.page
            f.open()
            f.fill()
            methods = []

            def interrupt(route):
                if bool(f.created) != after_post or (recover and len(methods) >= 2):
                    route.fallback()
                    return
                methods.append(route.request.method)
                if recover and len(methods) == 2:
                    route.fallback()
                else:
                    route.abort('failed')

            page.route('**/session-status', interrupt)
            f.save()
            status = page.locator('#passwords-otp-ap1-status')
            if recover:
                expect(status).to_contain_text('in Passwords gespeichert')
                expect(page.locator('.passwords-otp-ap3__code').last).to_have_text('••••••')
            else:
                expect(page.locator('#passwords-otp-diagnostic code')).to_have_text('session-status / save / network')
                assert ('unklar' in status.inner_text()) == after_post
                expect(page.locator('#passwords-otp-ap12-save')).to_have_count(0)
            assert methods == ['GET', 'GET']
            assert f.created == int(after_post)
        finally:
            f.close()
        passed('save-retry-' + ('after' if after_post else 'before') + '-post-' + ('success' if recover else 'failure'))
