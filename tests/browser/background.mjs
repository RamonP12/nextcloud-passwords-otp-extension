// Dedicated test browser with native tab visibility. Use Chromium's private
// debugging pipe so there is no listener or connection to a user browser.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

const fixture = JSON.parse(readFileSync(0, 'utf8'));
assert.equal(new URL(fixture.url).origin, 'https://fixture.invalid');
const profile = mkdtempSync(join(tmpdir(), 'otp-tabs-'));
const chrome = spawn(process.argv[2], ['--headless', '--no-sandbox', '--disable-dev-shm-usage',
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--remote-debugging-pipe', '--user-data-dir=' + profile, 'about:blank'],
    {stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe']});
const pending = new Map();
let sequence = 0, buffer = '', proofs = 0, lists = 0, sessionId;
let loaded;
const documentLoaded = new Promise(resolve => { loaded = resolve; });
function send(method, params = {}, sessionId = undefined) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
        pending.set(id, {resolve, reject});
        chrome.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + '\0');
    });
}
const page = (method, params) => send(method, params, sessionId);
chrome.stdio[4].setEncoding('utf8').on('data', chunk => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const message of messages) {
        const {id, result, error, method, params} = JSON.parse(message);
        if (id) {
            const call = pending.get(id);
            pending.delete(id);
            if (error) call.reject(new Error(error.message));
            else call.resolve(result);
        } else if (method === 'Page.loadEventFired') {
            loaded();
        } else if (method === 'Fetch.requestPaused') {
            const {requestId, request: {url}} = params;
            if (url.endsWith('/session-status')) proofs++;
            if (url.endsWith('/password/list')) lists++;
            const response = fixture.routes[url];
            if (response) void page('Fetch.fulfillRequest', {requestId, responseCode: 200, ...response});
            else void page('Fetch.failRequest', {requestId, errorReason: 'BlockedByClient'});
        }
    }
});
async function evaluate(expression) {
    const reply = await page('Runtime.evaluate', {expression, returnByValue: true, userGesture: true});
    assert.ok(!reply.exceptionDetails, reply.exceptionDetails?.text);
    return reply.result.value;
}
async function until(condition) {
    const deadline = Date.now() + 5000;
    while (!await evaluate(condition)) {
        if (Date.now() >= deadline) {
            const events = await evaluate('window.transitions || []');
            assert.fail('Timed out waiting for ' + condition + ' after ' + JSON.stringify(events));
        }
        await pause(25);
    }
}
async function click(selector) {
    const el = 'document.querySelector(' + JSON.stringify(selector) + ')';
    await until(el + '?.disabled === false');
    const rect = await evaluate('(' + el + '.getBoundingClientRect()).toJSON()');
    for (const type of ['mousePressed', 'mouseReleased']) {
        await page('Input.dispatchMouseEvent', {type, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2,
            button: 'left', clickCount: 1});
    }
}

const watchdog = setTimeout(() => chrome.kill('SIGKILL'), 45000);
try {
    const shell = (await send('Browser.getVersion')).product.startsWith('HeadlessChrome/');
    const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
    ({sessionId} = await send('Target.attachToTarget', {targetId, flatten: true}));
    await send('Target.activateTarget', {targetId});
    await page('Page.enable');
    await page('Emulation.setDeviceMetricsOverride', {width: 1280, height: 900, deviceScaleFactor: 1, mobile: false});
    await page('Page.addScriptToEvaluateOnNewDocument', {source: fixture.init});
    await page('Fetch.enable');
    await page('Page.navigate', {url: fixture.url});
    await documentLoaded;
    const code = "document.querySelector('.passwords-otp-ap3__code')";
    await until(code + '?.disabled === false');
    await evaluate(`window.transitions = [];
        for (const name of ['visibilitychange', 'freeze', 'resume', 'focus', 'blur'])
            window.addEventListener(name, e => {
                if (e.isTrusted && (e.target === window || e.target === document)) transitions.push(name === 'visibilitychange' ? document.visibilityState : name);
            }, true);`);
    await click('.passwords-otp-reveal');
    await until('/^[0-9]{6}$/.test(' + code + '.textContent)');
    const before = {proofs, lists};
    let other;
    async function switchTab(away) {
        if (shell) {
            // The standalone shell has no tab strip. Report its native
            // lifecycle transitions separately from the full browser test.
            await page('Emulation.setFocusEmulationEnabled', {enabled: !away});
            if (away) {
                await page('Page.setWebLifecycleState', {state: 'frozen'});
                await page('Page.setWebLifecycleState', {state: 'active'});
            }
        } else if (!other) {
            await evaluate("void window.open('about:blank', '_blank')");
            const targets = (await send('Target.getTargets')).targetInfos;
            other = targets.find(t => t.openerId === targetId && t.type === 'page')?.targetId;
            assert.ok(other, 'Second tab did not open');
            const windowOf = async targetId => (await send('Browser.getWindowForTarget', {targetId})).windowId;
            assert.equal(await windowOf(other), await windowOf(targetId));
            await send('Target.activateTarget', {targetId: other});
        } else await send('Target.activateTarget', {targetId: away ? other : targetId});
        await until('document.hidden === ' + away);
    }

    await switchTab(true);
    await until(code + ".textContent === '—' && " + code + '.disabled');
    assert.ok(await evaluate("['.passwords-otp-ap3__copy','.passwords-otp-reveal'].every(s=>document.querySelector(s).disabled)"));
    await evaluate('window.__otpTestTime += 31000');
    assert.deepEqual({proofs, lists}, before);
    await switchTab(false);
    await until(code + ".textContent === '••••••' && !" + code + '.disabled');
    assert.equal(lists, before.lists + 1);
    assert.deepEqual(await evaluate('__copied'), []);
    await click('.passwords-otp-ap3__copy');
    assert.deepEqual(await evaluate('__copied'), [fixture.nextCode]);
    for (let i = 0; i < 3; i++) {
        await switchTab(true);
        await switchTab(false);
    }
    await until('!' + code + '.disabled');
    assert.equal(lists, before.lists + 1);
    const events = await evaluate('transitions');
    for (const state of ['hidden', 'visible']) assert.ok(events.filter(x => x === state).length >= 4);
    for (const event of shell ? ['freeze', 'resume'] : ['blur', 'focus']) assert.ok(events.includes(event));

    await click('#passwords-otp-ap12-open');
    const field = name => "document.getElementById('passwords-otp-ap12-" + name + "')";
    await until("document.activeElement?.id === 'passwords-otp-ap12-label'");
    for (const [name, text] of [['label', 'New fixture'], ['password', 'SYNTHETIC-ONLY'], ['secret', fixture.secret]]) {
        await evaluate(field(name) + '.focus()');
        await page('Input.insertText', {text});
        assert.equal(await evaluate(field(name) + '.value'), text);
    }
    await switchTab(true);
    await switchTab(false);
    for (const name of ['password', 'secret']) assert.equal(await evaluate(field(name) + '.value'), '');
    assert.equal(await evaluate(field('label') + '.value'), 'New fixture');
    console.log(shell ? 'chromium-shell-freeze-resume' : 'native-chromium-tab-switches');
} finally {
    clearTimeout(watchdog);
    if (chrome.exitCode === null && !chrome.signalCode) {
        const done = once(chrome, 'exit');
        chrome.kill();
        await done;
    }
    rmSync(profile, {recursive: true, force: true, maxRetries: 3});
}
