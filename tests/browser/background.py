"""Run the compiled OTP page without Playwright forcing every tab into focus."""
import pathlib
import subprocess
import tempfile
import time
from playwright.sync_api import expect
from desktop import Fixture, TIME, fixture_code


def run_native(playwright, executable, passed):
    # Own a fresh, local-only browser. Never attach to an existing user profile.
    with tempfile.TemporaryDirectory(prefix='otp-tabs-') as profile:
        process = subprocess.Popen([executable, '--headless', '--no-sandbox', '--disable-dev-shm-usage',
                                    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
                                    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
                                   stderr=subprocess.DEVNULL)
        try:
            port = pathlib.Path(profile) / 'DevToolsActivePort'
            deadline = time.monotonic() + 15
            while not port.exists() and process.poll() is None and time.monotonic() < deadline:
                time.sleep(.05)
            assert port.exists(), 'Could not start the isolated tab test browser'
            address = 'http://127.0.0.1:' + port.read_text().splitlines()[0]
            browser = playwright.chromium.connect_over_cdp(address, no_defaults=True)
            try:
                context = browser.contexts[0]
                other = context.pages[0] if context.pages else context.new_page()
                fixture = Fixture(browser, context=context, preferences=['en-US'], expected_language='en')
                try:
                    check_visibility(fixture, other, passed)
                finally:
                    fixture.close()
            finally:
                browser.close()
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def check_visibility(f, other, passed):
    page = f.page
    code = page.locator('.passwords-otp-ap3__code')
    copy = page.locator('.passwords-otp-ap3__copy')
    reveal = page.locator('.passwords-otp-reveal')
    cdp = f.context.new_cdp_session(page)
    shell = cdp.send('Browser.getVersion')['product'].startswith('HeadlessChrome/')
    page.evaluate("""() => {
        window.transitions = [];
        for (const name of ['visibilitychange','freeze','resume','focus','blur'])
            window.addEventListener(name, e => {
                if (e.isTrusted) transitions.push(name === 'visibilitychange' ? document.visibilityState : name);
            }, true);
    }""")

    def switch(away):
        if shell:
            # Headless shell has no tab strip. Exercise Chromium's visibility
            # transitions via the lifecycle API and report these separately.
            if away:
                cdp.send('Emulation.setFocusEmulationEnabled', {'enabled': False})
                cdp.send('Page.setWebLifecycleState', {'state': 'frozen'})
                cdp.send('Page.setWebLifecycleState', {'state': 'active'})
            else:
                cdp.send('Emulation.setFocusEmulationEnabled', {'enabled': True})
        else:
            (other if away else page).bring_to_front()
        page.wait_for_function('hidden => document.hidden === hidden', arg=away, polling=50, timeout=5000)

    def reads(path):
        return sum(url.endswith(path) for url, _ in f.calls)

    reveal.click()
    expect(code).to_have_text(fixture_code())
    lists = reads('/password/list')
    proofs = reads('/session-status')
    switch(True)
    expect(code).to_have_text('—')
    expect(copy).to_be_disabled()
    expect(reveal).to_be_disabled()
    page.evaluate('__otpTestTime += 31000')
    assert reads('/password/list') == lists and reads('/session-status') == proofs
    switch(False)
    expect(code).to_have_text('••••••')
    assert reads('/password/list') == lists + 1
    assert page.evaluate('__copied') == []
    copy.click()
    assert page.evaluate('__copied') == [fixture_code(TIME + 31000)]
    for _ in range(3):
        switch(True)
        switch(False)
    expect(code).to_be_enabled()
    assert reads('/password/list') == lists + 1
    events = page.evaluate('transitions')
    assert events.count('hidden') >= 4 and events.count('visible') >= 4, events
    if shell:
        assert 'freeze' in events and 'resume' in events
        passed('chromium-shell-freeze-resume-and-visibility')
    else:
        assert 'blur' in events and 'focus' in events, events
        passed('native-chromium-tab-switches-and-background-refresh')
    f.open()
    f.fill()
    switch(True)
    switch(False)
    expect(page.locator('#passwords-otp-ap12-password')).to_have_value('')
    expect(page.locator('#passwords-otp-ap12-secret')).to_have_value('')
    expect(page.locator('#passwords-otp-ap12-label')).to_have_value('New fixture')
    assert f.created == 0
    passed('browser-visibility-clears-secrets-preserves-title')
