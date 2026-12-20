"""Single-code image import through the production dialog with synthetic files."""
import base64
import json
import subprocess
from playwright.sync_api import expect
from desktop import Fixture, NEW_SECRET, ROOT, SECRET, accessibility, no_overflow

LINK = 'otpauth://totp/Example:alice%2B1?secret=' + NEW_SECRET + '&issuer=Example&algorithm=SHA256&digits=8&period=45'
ZONE = '#passwords-otp-qr-zone'
FILE = '#passwords-otp-qr-file'
SUMMARY = '#passwords-otp-import-summary'
SAVE = '#passwords-otp-ap12-save'
PASSWORD = '#passwords-otp-ap12-password'


def make_images(browser):
    # Generate the codes outside the app, then use the browser's real codecs.
    output = subprocess.run(['node', '--input-type=module', '-e', """
        import qr from 'qr';
        import {readFileSync} from 'node:fs';
        const links = JSON.parse(readFileSync(0, 'utf8'));
        process.stdout.write(JSON.stringify(links.map(x => qr(x, 'raw', {border: 4}))));
    """], input=json.dumps([LINK, LINK.replace(NEW_SECRET, SECRET), 'https://example.invalid/PRIVATE']),
        cwd=ROOT, text=True, capture_output=True, check=True)
    page = browser.new_page()
    try:
        return page.evaluate("""codes => {
            function render(indices, type = 'image/png', side = 0) {
                const canvas = document.createElement('canvas'), scale = 6;
                canvas.width = Math.max(side, indices.reduce((n,i) => n + codes[i].length * scale, 0));
                canvas.height = Math.max(240, ...indices.map(i => codes[i].length * scale));
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = 'white';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = 'black';
                let left = 0;
                for (const i of indices) {
                    codes[i].forEach((row, y) => row.forEach((black, x) => {
                        if (black) ctx.fillRect(left + x*scale, y*scale, scale, scale);
                    }));
                    left += codes[i].length * scale;
                }
                const url = canvas.toDataURL(type);
                if (!url.startsWith('data:' + type + ';')) throw new Error('Missing test codec: ' + type);
                return url.split(',')[1];
            }
            return {png: render([0]), jpeg: render([0], 'image/jpeg', 2560), webp: render([1], 'image/webp'),
                    url: render([2]), pair: render([0, 0]), blank: render([], 'image/png', 320)};
        }""", json.loads(output.stdout))
    finally:
        page.close()


def transfer(page, *images, event='paste', mime='image/png', delay=False):
    # Use the real File and DataTransfer interfaces without reading the OS clipboard.
    prevented = page.locator(ZONE).evaluate("""(zone, [images, type, mime, delay]) => {
        const transfer = new DataTransfer();
        for (const image of images) {
            const bytes = Uint8Array.from(atob(image), x => x.charCodeAt(0));
            transfer.items.add(new File([bytes], 'PRIVATE.png', {type: mime}));
        }
        if (!images.length) transfer.setData('text/plain', 'PRIVATE');
        if (delay) {
            const file = transfer.files[0];
            file.arrayBuffer = () => new Promise(resolve => {
                window.finishRead = async () => {
                    const buffer = await Blob.prototype.arrayBuffer.call(file);
                    resolve(buffer);
                    return new Uint8Array(buffer);
                };
            });
        }
        const event = new Event(type, {bubbles: true, cancelable: true});
        Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', {value: transfer});
        return !zone.dispatchEvent(event);
    }""", [images, event, mime, delay])
    assert prevented


def open_qr(f):
    f.open()
    f.page.locator('#passwords-otp-qr-toggle').press('Enter')
    expect(f.page.locator(ZONE)).to_be_focused()
    expect(f.page.locator(SAVE)).to_be_disabled()


def hide_and_return(page):
    page.evaluate("""() => {
        for (const value of [true, false]) {
            Object.defineProperty(document, 'hidden', {value, configurable: true});
            document.dispatchEvent(new Event('visibilitychange'));
        }
    }""")


def run_cases(browser, passed):
    images = make_images(browser)
    f = Fixture(browser, width=350, height=800, locale='en-US', expected_language='en')
    try:
        page = f.page
        open_qr(f)
        no_overflow(page)
        accessibility(page)
        before = list(f.calls)
        transfer(page, images['png'])
        summary = page.locator(SUMMARY)
        expect(summary).to_be_focused()
        for text in ['Example', 'alice+1', 'SHA-256', '8 digits', '45 seconds', '160 bits']:
            expect(summary).to_contain_text(text)
        for private in [NEW_SECRET, 'otpauth:', 'PRIVATE.png', 'data:image/png']:
            assert private not in page.get_by_role('dialog').inner_html()
        no_overflow(page)
        accessibility(page)
        confirm = page.get_by_role('checkbox')
        expect(confirm).not_to_be_checked()
        page.locator(PASSWORD).fill('SYNTHETIC-ONLY')
        page.locator('#passwords-otp-ap12-dialog form').evaluate('(form) => form.requestSubmit()')
        expect(page.locator(SAVE)).to_be_disabled()
        assert f.created == 0 and f.calls == before and not page.evaluate('__copied')
        confirm.press('Space')
        f.save()
        expect(page.get_by_role('dialog')).to_have_count(0)
        assert f.created == 1
        entry = f.records[-1]
        assert all(marker not in json.dumps(entry) for marker in ['otpauth:', 'PRIVATE.png', 'data:image'])
        assert json.loads(json.loads(entry['customFields'])[0]['value']) == {
            'issuer': 'Example', 'accountName': 'alice+1', 'secret': NEW_SECRET, 'type': 'totp',
            'algorithm': 'sha256', 'digits': 8, 'period': 45}
        expect(page.locator('.passwords-otp-ap3__code').last).to_have_text('••••••••')
    finally:
        f.close()
    passed('qr-paste-local-review-keyboard-accessibility-and-create')

    f = Fixture(browser, locale='en-US', expected_language='en')
    try:
        page = f.page
        open_qr(f)
        before = list(f.calls)
        with page.expect_file_chooser() as chooser:
            page.locator('#passwords-otp-qr-choose').click()
        chooser.value.set_files({'name': 'PRIVATE.jpg', 'mimeType': 'image/jpeg',
                                 'buffer': base64.b64decode(images['jpeg'])})
        expect(page.locator(SUMMARY)).to_contain_text('160 bits')
        page.locator(PASSWORD).fill('SYNTHETIC-ONLY')
        page.get_by_role('checkbox').press('Space')
        page.get_by_role('button', name='Check another QR code').click()
        expect(page.locator(ZONE)).to_be_focused()
        expect(page.locator(SAVE)).to_be_disabled()
        assert not page.locator(FILE).evaluate('e => e.files.length')
        passed('qr-file-picker-downscale-jpeg-and-replace')
        transfer(page, images['webp'], event='drop', mime='image/webp')
        expect(page.locator(SUMMARY)).to_contain_text('80 bits')
        expect(page.locator(PASSWORD)).to_have_value('')
        checks = page.get_by_role('checkbox')
        expect(checks).to_have_count(2)
        checks.first.press('Space')
        expect(page.locator(SAVE)).to_be_disabled()
        checks.last.press('Space')
        expect(page.locator(SAVE)).to_be_enabled()
        page.locator(PASSWORD).fill('SYNTHETIC-ONLY')
        assert f.calls == before
        hide_and_return(page)
        expect(page.locator(SUMMARY)).to_have_count(0)
        expect(page.locator(SAVE)).to_be_disabled()
        expect(page.get_by_role('dialog')).to_contain_text('cancelled the import')
        transfer(page, images['png'])
        expect(page.locator(PASSWORD)).to_have_value('')
        expect(checks).not_to_be_checked()
        page.locator('#passwords-otp-manual').click()
        expect(page.locator('#passwords-otp-ap12-secret')).to_have_value('')
        assert f.created == 0
    finally:
        f.close()
    passed('qr-drop-webp-short-key-two-consents-and-tab-switch')

    f = Fixture(browser, locale='en-US', expected_language='en')
    try:
        page = f.page
        open_qr(f)
        before = list(f.calls)
        dialog = page.get_by_role('dialog')
        for inputs, message in [
            ([], 'Choose one still'), ([images['pair']], 'Multiple images or QR codes'),
            ([images['blank']], 'No readable QR code'), ([images['png']] * 2, 'Multiple images or QR codes'),
            ([images['url']], 'does not contain a supported'),
        ]:
            transfer(page, *inputs)
            expect(dialog).to_contain_text(message)
            expect(page.locator(SAVE)).to_be_disabled()
            expect(page.locator(SUMMARY)).to_have_count(0)
            assert 'PRIVATE' not in dialog.inner_html()
        page.locator(FILE).set_input_files({'name': 'PRIVATE.png', 'mimeType': 'image/png',
                                            'buffer': b'<svg xmlns="http://www.w3.org/2000/svg"/>'})
        expect(dialog).to_contain_text('Choose one still')
        assert not page.locator(FILE).evaluate('e => e.files.length')
        transfer(page, images['png'])
        expect(page.locator(SUMMARY)).to_be_visible()
        assert f.calls == before and f.created == 0
    finally:
        f.close()
    passed('qr-reject-ambiguous-unsupported-empty-and-spoofed-input-then-recover')

    for action in ['hide', 'switch', 'cancel', 'lock']:
        f = Fixture(browser)
        try:
            page = f.page
            open_qr(f)
            transfer(page, images['png'], delay=True)
            expect(page.locator(ZONE)).to_have_attribute('aria-busy', 'true')
            if action == 'hide':
                hide_and_return(page)
                expect(page.get_by_role('dialog')).to_contain_text('Import abgebrochen')
                expect(page.locator(ZONE)).to_have_attribute('aria-busy', 'false')
            elif action == 'switch':
                page.locator('#passwords-otp-import-toggle').click()
                expect(page.locator('#passwords-otp-import-link')).to_be_focused()
            elif action == 'cancel':
                page.keyboard.press('Escape')
                expect(page.get_by_role('dialog')).to_have_count(0)
                open_qr(f)
            else:
                page.locator('#passwords-otp-dialog-lock').click()
                expect(page.get_by_role('dialog')).to_have_count(0)
                expect(page.locator('#passwords-otp-ap1-status')).to_contain_text('Tresor gesperrt')
            assert page.evaluate('''async () => {
                const buffer = await window.finishRead();
                delete window.finishRead;
                return buffer.every(value => value === 0);
            }''')
            expect(page.locator(SUMMARY)).to_have_count(0)
            if action != 'lock':
                expect(page.locator(SAVE)).to_be_disabled()
            if action == 'hide':
                transfer(page, images['webp'], mime='image/webp')
                expect(page.locator(SUMMARY)).to_contain_text('80 Bit')
            assert f.created == 0
        finally:
            f.close()
        passed('qr-discard-inflight-file-on-' + action)
