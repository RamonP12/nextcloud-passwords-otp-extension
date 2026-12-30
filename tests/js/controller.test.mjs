import {createTranslator} from '../../src/l10n/translator.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOtpController} from '../../src/ui/controller.mjs';
import {clearSensitiveDom} from '../../src/ui/dom-safety.mjs';
import {createErrorMessage, messageFor, safeCreateErrorCode} from '../../src/ui/messages.mjs';
import {makeSessionCheck, SessionCheckFailure} from '../../src/ap9/session-check.mjs';
import {readIdlePolicy, SessionFault} from '../../src/ap1/session.mjs';
import {deferred, settle} from './helpers.mjs';

const german = createTranslator('de');

const account = {id: 'synthetic', title: 'Synthetic account', type: 'totp', period: 30,
    algorithm: 'sha1', digits: 6};
const snapshot = (state = 'ready', extra = {}) => ({state, needsChallenge: false, needsToken: false,
    providers: [], otpCount: state === 'ready' ? 1 : null,
    invalidOtpCount: 0, unsupportedOtpCount: 0, otpAccounts: state === 'ready' ? [account] : [], ...extra});
const otp = (code = '001234', extraRows = []) => ({state: 'ready', notice: '', rows: [
    {account, code, remainingMs: code === null ? 0 : 29000, copyDisabled: code === null, hidden: false}, ...extraRows]});
const emptyOtp = () => ({state: 'locked', rows: [], notice: ''});
const auth = () => ({password: 'SYNTHETIC-MASTER-PASSWORD', providerId: 'provider', otpCode: '001234'});
const values = () => ({label: 'Synthetic service', username: 'synthetic@example.invalid',
    password: 'SYNTHETIC-SERVICE-PASSWORD', secret: 'JBSWY3DPEHPK3PXP'});

function fixture(options = {}) {
    const calls = [], publications = [], clears = [], focuses = [], unlockInputs = [], createInputs = [];
    let state, presenterOptions, verificationCount = 0, bootstrapSignal;
    const doc = {hidden: false};
    const config = options.config || {status: 'ready', sessionFingerprint: 'a'.repeat(64)};
    const validated = {baseUrl: 'https://fixture.invalid/', apiRoot: 'https://fixture.invalid/apps/passwords/api/',
        user: 'SYNTHETIC-USER', token: 'SYNTHETIC-TOKEN'};
    const client = {syntheticClient: true};
    const now = options.now ?? Date.now;
    const session = {
        state: 'new', disposed: false,
        async begin() {
            calls.push('begin');
            session.listedAt = now();
            const result = options.begin ? await options.begin(session) : snapshot(options.initial || 'ready', options.initialFields);
            if (!session.disposed) session.state = result.state;
            return result;
        },
        async unlock(credentials) {
            calls.push('unlock');
            session.listedAt = now();
            unlockInputs.push({reference: credentials, received: {...credentials}});
            const result = options.unlock ? await options.unlock(credentials, session) : snapshot();
            if (!session.disposed) session.state = result.state;
            return result;
        },
        async assertCreateAccess() {
            calls.push('probe');
            return options.probe ? options.probe(session) : true;
        },
        async refreshAccounts() {
            calls.push('refresh');
            session.listedAt = now();
            return options.refresh ? options.refresh(session) : snapshot();
        },
        async createNewOtp(input, context) {
            calls.push('create');
            createInputs.push({reference: input, received: {...input}, context});
            return options.create ? options.create(input, context, session) : {snapshot: snapshot(), id: 'new'};
        },
        dispose() {
            calls.push('dispose');
            session.disposed = true;
            session.state = 'locked';
            options.dispose?.();
        },
        close() {
            calls.push('close');
            session.disposed = true;
            session.state = 'locked';
            return options.close ? options.close() : Promise.resolve();
        },
    };
    const verify = async () => {
        calls.push('verify');
        verificationCount++;
        return options.verify ? options.verify(verificationCount, session) : true;
    };
    const presenter = {
        setSession(value) { assert.equal(value, session); calls.push('set-session'); },
        render(value, query) {
            calls.push(['render', value.state, query]);
            presenterOptions.publish(value.state === 'ready' ? otp() : emptyOtp());
        },
        filter(query) { calls.push(['filter', query]); },
        copy(id) { calls.push(['copy', id]); },
        conceal() { calls.push('conceal'); },
        toggleCode(id) { calls.push(['toggle', id]); },
        clearCodes() { calls.push('clear-codes'); presenterOptions.publish(otp(null)); },
        invalidateCodes() { calls.push('invalidate'); presenterOptions.publish(otp(null)); },
        visibilityChanged() { calls.push('visibility'); },
        focusChanged() { calls.push('focus'); },
        dispose() {
            calls.push('presenter-dispose');
            presenterOptions.publish(emptyOtp());
            options.presenterDispose?.();
        },
    };
    const controller = createOtpController({config, t: german, now: options.now, pageUrl: 'https://fixture.invalid/apps/passwords_otp/',
        reserveTab: options.reserveTab ?? (async () => 'held'),
        doc, fetcher: () => { throw new Error('network must be injected'); },
        publish: next => { state = next; publications.push(next); },
        clear: instruction => { clears.push(instruction); options.clear?.(instruction); },
        focus: name => { focuses.push(name); },
        sodiumReady: async () => { calls.push('sodium'); return options.sodium?.(); },
        bootstrap: async (initial, pageUrl, document, fetcher, signal) => {
            calls.push('bootstrap'); bootstrapSignal = signal;
            if (options.bootstrap) return options.bootstrap(validated, signal);
            return validated;
        },
        createClient: credentials => {
            calls.push('client');
            assert.equal(credentials, validated);
            assert.equal(credentials.token, 'SYNTHETIC-TOKEN');
            if (options.createClient) return options.createClient(credentials);
            return client;
        },
        createSession: instance => {
            calls.push('session');
            assert.equal(instance, client);
            if (options.createSession) return options.createSession(instance);
            return session;
        },
        createPresenter: callbacks => { presenterOptions = callbacks; calls.push('presenter'); return presenter; },
        checkSession: (initial, url, fetcher, optionsForCheck) => {
            assert.equal(initial, config);
            calls.push('check-factory');
            if (options.request) return makeSessionCheck({...initial, sessionStatusUrl: url + 'session-status'},
                url, options.request, optionsForCheck);
            return verify;
        },
    });
    return {controller, calls, publications, clears, focuses, session, doc, validated,
        unlockInputs, createInputs, verify, state: () => state,
        presenterOptions: () => presenterOptions, bootstrapSignal: () => bootstrapSignal,
        count: name => calls.filter(value => value === name).length,
        async ready() { await controller.start(); assert.equal(state.mode, options.initial || 'ready'); return this; },
    };
}

test('Startup checks session before credentials, after session construction, and after begin', async () => {
    const f = fixture();
    await f.ready();
    assert.deepEqual(f.calls.filter(value => typeof value === 'string'), [
        'check-factory', 'presenter', 'sodium', 'verify', 'bootstrap', 'client', 'session', 'set-session', 'verify', 'begin', 'verify']);
    assert.equal(f.validated.token, '');
    assert.equal(f.validated.user, '');
    assert.doesNotMatch(JSON.stringify(f.publications), /SYNTHETIC-TOKEN|SYNTHETIC-USER|syntheticClient/);
    await f.controller.start();
    assert.equal(f.count('bootstrap'), 1, 'startup is one-shot');
    f.controller.pageHide();
});

test('Unavailable integration fails before bootstrap and cannot be restarted', async () => {
    const f = fixture({config: {status: 'unavailable'}});
    await f.controller.start();
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().canReload, true);
    assert.equal(f.count('bootstrap'), 0);
    await f.controller.start();
    assert.equal(f.count('bootstrap'), 0);
});

test('Rejected initial session never requests a bearer token', async () => {
    const f = fixture({verify: () => false});
    await f.controller.start();
    assert.equal(f.count('bootstrap'), 0);
    assert.equal(f.count('client'), 0);
    assert.equal(f.state().mode, 'locked');
});

test('Startup clears bootstrap credentials when client construction throws', async () => {
    const f = fixture({createClient: () => { throw new Error('PRIVATE-CONSTRUCTION-ERROR'); }});
    await f.controller.start();
    assert.equal(f.validated.user, '');
    assert.equal(f.validated.token, '');
    assert.equal(f.state().mode, 'locked');
    assert.doesNotMatch(JSON.stringify(f.publications), /PRIVATE-CONSTRUCTION-ERROR/);
});

test('Startup clears bootstrap credentials when session construction throws', async () => {
    const f = fixture({createSession: () => { throw new Error('PRIVATE-CONSTRUCTION-ERROR'); }});
    await f.controller.start();
    assert.equal(f.validated.user, '');
    assert.equal(f.validated.token, '');
    assert.equal(f.state().mode, 'locked');
});

test('Pagehide while waiting for sodium aborts startup before credentials', async () => {
    const sodium = deferred();
    const f = fixture({sodium: () => sodium.promise});
    const pending = f.controller.start();
    await settle();
    f.controller.pageHide();
    assert.equal(f.state().mode, 'locked');
    sodium.resolve();
    await pending;
    assert.equal(f.count('bootstrap'), 0);
    assert.equal(f.count('client'), 0);
});

test('Late bootstrap after pagehide is wiped without constructing a client', async () => {
    const pendingBootstrap = deferred();
    const f = fixture({bootstrap: async value => { await pendingBootstrap.promise; return value; }});
    const pending = f.controller.start();
    await settle();
    f.controller.pageHide();
    assert.equal(f.bootstrapSignal().aborted, true);
    pendingBootstrap.resolve();
    await pending;
    assert.equal(f.validated.user, '');
    assert.equal(f.validated.token, '');
    assert.equal(f.count('client'), 0);
    assert.equal(f.state().mode, 'locked');
});

test('Late begin completion after pagehide cannot publish ready state', async () => {
    const pendingBegin = deferred();
    const f = fixture({begin: () => pendingBegin.promise});
    const pending = f.controller.start();
    await settle();
    f.controller.pageHide();
    const closedAt = f.publications.length;
    pendingBegin.resolve(snapshot());
    await pending;
    assert.equal(f.count('close'), 1);
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().snapshot, null);
    assert.equal(f.publications.slice(closedAt).some(state => state.mode === 'ready'), false);
});

test('Unsupported or missing required 2FA providers fail closed', async () => {
    for (const providers of [[], [{id: 'unsupported', supported: false}]]) {
        const f = fixture({initial: 'needs-auth', initialFields: {needsToken: true, providers}});
        await f.controller.start();
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.session.disposed, true);
        assert.match(f.state().status, /2FA-Anbieter/);
        assert.equal(f.count('unlock'), 0);
    }
});

test('Challenge and supported token requirements focus the relevant field', async () => {
    for (const [fields, expected] of [
        [{needsChallenge: true}, 'master'],
        [{needsToken: true, providers: [{id: 'provider', supported: true}]}, 'token'],
    ]) {
        const f = fixture({initial: 'needs-auth', initialFields: fields});
        await f.ready();
        assert.equal(f.focuses.at(-1), expected);
        f.controller.pageHide();
    }
});

test('Unlock scrubs caller values immediately and duplicate submit cannot alter the in-flight values or busy flag', async () => {
    const gate = deferred();
    const f = fixture({initial: 'needs-auth', verify: number => number === 4 ? gate.promise : true});
    await f.ready();
    const input = auth();
    const pending = f.controller.unlock(input);
    assert.equal(f.state().unlockBusy, true);
    assert.equal(input.password, '');
    assert.equal(input.otpCode, '');
    await f.controller.unlock(input);
    assert.equal(f.state().unlockBusy, true);
    gate.resolve(true);
    await pending;
    assert.equal(f.count('unlock'), 1);
    assert.equal(f.unlockInputs[0].received.password, 'SYNTHETIC-MASTER-PASSWORD');
    assert.equal(f.unlockInputs[0].received.otpCode, '001234');
    assert.equal(f.unlockInputs[0].reference.password, '');
    assert.equal(f.unlockInputs[0].reference.otpCode, '');
    assert.equal(f.state().unlockBusy, false);
    assert.equal(f.state().mode, 'ready');
    assert.doesNotMatch(JSON.stringify(f.publications), /SYNTHETIC-MASTER-PASSWORD/);
    f.controller.pageHide();
});

test('Only the precise invalid-master-key error permits an unlock retry', async () => {
    let attempt = 0;
    const f = fixture({initial: 'needs-auth', initialFields: {needsChallenge: true},
        unlock: async () => { if (++attempt === 1) throw new SessionFault('invalid-master-key'); return snapshot(); }});
    await f.ready();
    const first = auth();
    await f.controller.unlock(first);
    assert.equal(f.state().mode, 'needs-auth');
    assert.equal(f.state().unlockError, 'invalid-master-key');
    assert.equal(f.state().unlockBusy, false);
    assert.equal(f.session.disposed, false);
    assert.equal(f.focuses.at(-1), 'master');
    await f.controller.unlock(auth());
    assert.equal(f.state().mode, 'ready');
    assert.equal(f.count('unlock'), 2);
    f.controller.pageHide();
});

test('Arbitrary authentication errors never masquerade as a wrong master password', async () => {
    for (const code of ['auth-invalid', 'auth-required', 'api-error', 'PRIVATE-ERROR-CODE', '__proto__']) {
        const f = fixture({initial: 'needs-auth', unlock: async () => { throw new SessionFault(code); }});
        await f.ready();
        await f.controller.unlock(auth());
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.state().unlockError, '');
        assert.equal(f.session.disposed, true);
        assert.doesNotMatch(JSON.stringify(f.publications), /PRIVATE-ERROR-CODE|SYNTHETIC-MASTER-PASSWORD/);
    }
});

test('Nextcloud proof is required before and after unlocking', async () => {
    for (const failingCheck of [4, 5]) {
        const f = fixture({initial: 'needs-auth', verify: number => number !== failingCheck});
        await f.ready();
        await f.controller.unlock(auth());
        assert.equal(f.count('unlock'), failingCheck === 4 ? 0 : 1);
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.session.disposed, true);
    }
});

test('Pagehide during unlock prevents a late success from reopening the vault', async () => {
    const gate = deferred();
    const f = fixture({initial: 'needs-auth', unlock: () => gate.promise});
    await f.ready();
    const input = auth();
    const pending = f.controller.unlock(input);
    await settle();
    f.controller.pageHide();
    const closedAt = f.publications.length;
    gate.resolve(snapshot());
    await pending;
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().snapshot, null);
    assert.equal(f.unlockInputs[0].reference.password, '');
    assert.equal(f.publications.slice(closedAt).some(state => state.mode === 'ready'), false);
});

test('Opening CREATE invalidates codes, then performs Nextcloud, Passwords and Nextcloud checks in sequence', async () => {
    const f = fixture();
    await f.ready();
    const start = f.calls.length;
    await f.controller.openCreate();
    assert.deepEqual(f.calls.slice(start), ['clear-codes', 'verify', 'probe', 'verify']);
    assert.equal(f.state().createOpen, true);
    assert.equal(f.state().createOpening, false);
    assert.equal(f.focuses.at(-1), 'label');
    await f.controller.openCreate();
    assert.equal(f.count('probe'), 1);
    assert.equal(f.controller.closeCreate(), true);
    assert.equal(f.state().createOpen, false);
    assert.equal(f.focuses.at(-1), 'create');
    f.controller.pageHide();
});

test('Duplicate open while probing never makes a second request or clears opening state', async () => {
    const gate = deferred();
    const f = fixture({probe: () => gate.promise});
    await f.ready();
    const pending = f.controller.openCreate();
    await settle();
    await f.controller.openCreate();
    assert.equal(f.count('probe'), 1);
    assert.equal(f.state().createOpening, true);
    assert.equal(f.state().createOpen, false);
    assert.equal(f.state().otp.rows[0].code, null);
    assert.equal(f.presenterOptions().ensureAccounts(), false);
    f.controller.copy('synthetic');
    f.controller.toggleCode('synthetic');
    assert.equal(f.calls.some(call => ['copy', 'toggle'].includes(call[0])), false);
    gate.resolve(true);
    await pending;
    assert.equal(f.state().createOpen, true);
    f.controller.pageHide();
});

test('Pagehide during CREATE probe cannot open the late dialog', async () => {
    const gate = deferred();
    const f = fixture({probe: () => gate.promise});
    await f.ready();
    const pending = f.controller.openCreate();
    await settle();
    f.controller.pageHide();
    gate.resolve(true);
    await pending;
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().createOpen, false);
    assert.equal(f.focuses.includes('label'), false);
});

test('Both Nextcloud guards around the CREATE probe are mandatory', async () => {
    for (const failingCheck of [4, 5]) {
        const f = fixture({verify: number => number !== failingCheck});
        await f.ready();
        await f.controller.openCreate();
        assert.equal(f.count('probe'), failingCheck === 4 ? 0 : 1);
        assert.equal(f.state().createOpen, false);
        assert.equal(f.state().mode, 'locked');
    }
});

test('Disposed API expiry and rate-limit errors preserve their precise cause', async () => {
    for (const code of ['passwords-session-expired', 'auth-rate-limited']) {
        const f = fixture({probe: session => { session.dispose(); throw new SessionFault(code); }});
        await f.ready();
        await f.controller.openCreate();
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.state().status, createErrorMessage(code, german));
        assert.equal(f.state().createOpen, false);
        if (code === 'auth-rate-limited') assert.match(f.state().status, /nicht als abgelaufen nachgewiesen/);
    }
});

test('Transient probe failure before POST allows an explicit retry', async () => {
    let attempt = 0;
    const f = fixture({probe: () => { if (++attempt === 1) throw new SessionFault('create-auth-unavailable'); return true; }});
    await f.ready();
    await f.controller.openCreate();
    assert.equal(f.state().mode, 'ready');
    assert.equal(f.state().statusType, 'warning');
    assert.equal(f.state().createOpen, false);
    assert.equal(f.state().createOpening, false);
    await f.controller.openCreate();
    assert.equal(f.state().createOpen, true);
    assert.equal(f.count('probe'), 2);
    f.controller.pageHide();
});

test('CREATE requires an opened, ready dialog and clears refused secrets', async () => {
    const f = fixture();
    await f.ready();
    const input = values();
    await f.controller.create(input);
    assert.equal(input.password, '');
    assert.equal(input.secret, '');
    assert.equal(f.count('create'), 0);
    f.controller.pageHide();
});

test('CREATE passes the live verifier to the domain; duplicate submits cannot unblock the in-flight write', async () => {
    const gate = deferred();
    const f = fixture({create: () => gate.promise});
    await f.ready();
    await f.controller.openCreate();
    const input = values();
    const pending = f.controller.create(input);
    assert.equal(input.password, '');
    assert.equal(input.secret, '');
    assert.equal(f.state().createBusy, true);
    const checks = f.count('verify');
    assert.equal(await f.createInputs[0].context.verifySession(), true);
    assert.equal(f.count('verify'), checks + 1);
    assert.equal(f.controller.closeCreate(), false);
    await f.controller.create(input);
    assert.equal(f.count('create'), 1);
    assert.equal(f.state().createBusy, true);
    gate.resolve({snapshot: snapshot(), id: 'new'});
    await pending;
    assert.equal(f.createInputs[0].received.password, 'SYNTHETIC-SERVICE-PASSWORD');
    assert.equal(f.createInputs[0].reference.password, '');
    assert.equal(f.createInputs[0].reference.secret, '');
    assert.equal(f.state().createBusy, false);
    assert.equal(f.state().createOpen, false);
    assert.equal(f.state().statusType, 'success');
    assert.equal(f.focuses.at(-1), 'create');
    assert.doesNotMatch(JSON.stringify(f.publications), /SYNTHETIC-SERVICE-PASSWORD|JBSWY3DPEHPK3PXP/);
    f.controller.pageHide();
});

test('Validation error preserves the dialog, clears secrets and focuses its error field', async () => {
    const f = fixture({create: async () => { throw new SessionFault('create-invalid-secret'); }});
    await f.ready();
    await f.controller.openCreate();
    const input = values();
    await f.controller.create(input);
    assert.equal(f.state().mode, 'ready');
    assert.equal(f.state().createOpen, true);
    assert.equal(f.state().createBusy, false);
    assert.equal(f.state().createError, 'create-invalid-secret');
    assert.equal(f.focuses.at(-1), 'secret');
    assert.equal(input.secret, '');
    assert.equal(f.createInputs[0].reference.secret, '');
    f.controller.pageHide();
});

test('Unknown CREATE errors never carry secret exception details into public state', async () => {
    for (const code of ['create-PRIVATE-SECRET', '__proto__', 'constructor', {private: 'PRIVATE-SECRET'}]) {
        const f = fixture({create: async () => { throw {code, message: 'PRIVATE-MESSAGE', stack: 'PRIVATE-STACK'}; }});
        await f.ready();
        await f.controller.openCreate();
        await f.controller.create(values());
        assert.equal(f.state().createError, 'create-failed');
        assert.doesNotMatch(JSON.stringify(f.publications), /PRIVATE/);
        f.controller.pageHide();
    }
});

test('Ambiguous CREATE blocks all retry paths and preserves the warning against late callbacks', async () => {
    const f = fixture({create: async (input, context, session) => {
        session.dispose(); throw new SessionFault('create-uncertain');
    }});
    await f.ready();
    await f.controller.openCreate();
    await f.controller.create(values());
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().createBlocked, true);
    const status = f.state().status;
    assert.equal(status, createErrorMessage('create-uncertain', german));
    await f.controller.openCreate();
    await f.controller.create(values());
    f.presenterOptions().fatal('LATE-LESS-PRECISE-CAUSE');
    f.presenterOptions().notify('LATE-FEEDBACK');
    f.presenterOptions().publish(otp());
    assert.equal(f.count('create'), 1);
    assert.equal(f.state().status, status);
    assert.equal(f.state().otp.rows.length, 0);
    assert.equal(f.state().feedback, '');
});

test('Late CREATE success after pagehide cannot publish an entry or a success message', async () => {
    const gate = deferred();
    const f = fixture({create: () => gate.promise});
    await f.ready();
    await f.controller.openCreate();
    const pending = f.controller.create(values());
    f.controller.pageHide();
    const closedAt = f.publications.length;
    gate.resolve({snapshot: snapshot(), id: 'new'});
    await pending;
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().createOpen, false);
    assert.equal(f.state().createBusy, false);
    assert.equal(f.createInputs[0].reference.secret, '');
    assert.equal(f.publications.slice(closedAt).some(state => state.statusType === 'success'), false);
});

test('BFCache restore remains terminal and cannot be overwritten by late CREATE errors', async () => {
    const gate = deferred();
    const f = fixture({create: () => gate.promise});
    await f.ready();
    await f.controller.openCreate();
    const pending = f.controller.create(values());
    f.controller.pageHide();
    f.controller.pageShow({persisted: true});
    const restoredStatus = f.state().status;
    gate.reject(new SessionFault('create-invalid-secret'));
    await pending;
    assert.equal(f.state().status, restoredStatus);
    assert.equal(f.state().createError, '');
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().canReload, true);
    await f.controller.start();
    await f.controller.openCreate();
    assert.equal(f.count('bootstrap'), 1);
    assert.equal(f.count('probe'), 1);
    assert.equal(f.controller.closeCreate(), false);
});

test('Persisted pageshow locks even when no pagehide event was observed', async () => {
    const f = fixture();
    await f.ready();
    f.controller.pageShow({persisted: true});
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.count('close'), 1);
    f.controller.copy('synthetic');
    assert.equal(f.calls.some(value => Array.isArray(value) && value[0] === 'copy'), false);
});

test('Regular pageshow preserves the current session', async () => {
    const f = fixture();
    await f.ready();
    f.controller.pageShow({persisted: false});
    assert.equal(f.state().mode, 'ready');
    assert.equal(f.count('close'), 0);
    f.controller.pageHide();
});

test('Pagehide locks synchronously without waiting for best-effort server revocation', async () => {
    const closed = deferred();
    const f = fixture({close: () => closed.promise});
    await f.ready();
    f.controller.pageHide();
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.session.disposed, true);
    assert.equal(f.state().otp.rows.length, 0);
    assert.equal(f.clears.at(-1).lock, true);
    f.controller.pageHide();
    assert.equal(f.count('close'), 1);
    closed.reject(new Error('synthetic failed best-effort revocation'));
    await settle();
});

test('Cleanup exceptions cannot prevent terminal view clearing or server close attempts', async () => {
    const f = fixture({dispose: () => { throw new Error('synthetic dispose failure'); }});
    await f.ready();
    assert.throws(() => f.controller.fail(), /synthetic dispose failure/);
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.count('presenter-dispose'), 1);
    assert.equal(f.clears.at(-1).lock, true);
    const g = fixture({presenterDispose: () => { throw new Error('synthetic presenter failure'); }});
    await g.ready();
    assert.throws(() => g.controller.pageHide(), /synthetic presenter failure/);
    assert.equal(g.state().mode, 'locked');
    assert.equal(g.count('close'), 1);
    assert.equal(g.session.disposed, true);
});

test('Search and copy delegate only while authorized, preserving the active query after CREATE', async () => {
    const f = fixture();
    await f.ready();
    f.controller.filter('service');
    f.controller.copy('synthetic');
    assert.equal(f.state().query, 'service');
    assert.ok(f.calls.some(value => Array.isArray(value) && value[0] === 'filter' && value[1] === 'service'));
    await f.controller.openCreate();
    await f.controller.create(values());
    assert.ok(f.calls.some(value => Array.isArray(value) && value[0] === 'render' && value[2] === 'service'));
    f.controller.pageHide();
    const at = f.calls.length;
    f.controller.filter('must-not-appear');
    f.controller.copy('synthetic');
    assert.equal(f.calls.length, at);
    assert.equal(f.state().query, '');
});

test('Background clears input and code DOM before delegating the visibility event', async () => {
    const f = fixture();
    await f.ready();
    f.doc.hidden = true;
    f.controller.visibilityChanged();
    assert.deepEqual(f.clears.at(-1), {inputs: true, codes: true, background: true});
    assert.equal(f.calls.at(-1), 'visibility');
    assert.equal(f.presenterOptions().isHidden(), true);
    f.doc.hidden = false;
    f.controller.focusChanged();
    assert.equal(f.calls.at(-1), 'focus');
    assert.equal(f.presenterOptions().isHidden(), true, 'early focus must wait for visibility bookkeeping');
    f.controller.visibilityChanged();
    assert.equal(f.presenterOptions().isHidden(), false);
    f.controller.pageHide();
});

test('Presenter partial calculation does not scrub existing codes; revocation does', async () => {
    const f = fixture();
    await f.ready();
    const second = {account: {...account, id: 'second'}, code: null, remainingMs: 0, copyDisabled: true, hidden: false};
    const before = f.clears.length;
    f.presenterOptions().publish(otp('001234', [second]));
    assert.equal(f.clears.length, before, 'an added null row is not a revocation of the first row');
    f.presenterOptions().publish(otp(null, [second]));
    assert.deepEqual(f.clears.at(-1), {codes: true});
    const revoked = f.clears.length;
    f.presenterOptions().publish(otp(null, [second]));
    assert.equal(f.clears.length, revoked, 'already empty rows do not need repeated DOM scrubs');
    f.presenterOptions().publish(otp());
    f.presenterOptions().publish(emptyOtp());
    assert.deepEqual(f.clears.at(-1), {codes: true});
    f.controller.pageHide();
});

test('Message lookup rejects prototype keys and unknown exception objects', () => {
    for (const code of ['__proto__', 'constructor', 'toString', 'PRIVATE', undefined, null, {}]) {
        assert.equal(safeCreateErrorCode(code), 'create-failed');
        assert.equal(typeof createErrorMessage(code), 'string');
        assert.equal(typeof messageFor(code), 'string');
        assert.doesNotMatch(createErrorMessage(code), /PRIVATE/);
        assert.doesNotMatch(messageFor(code), /PRIVATE/);
    }
    assert.equal(safeCreateErrorCode('create-invalid-secret'), 'create-invalid-secret');
});

test('Synchronous DOM erasure is restricted to the app and dialog portal', () => {
    function root(id) {
        const selectors = {
            'input[data-otp-secret]': [{value: 'SYNTHETIC-SECRET'}],
            '.passwords-otp-ap3__code': [{textContent: '001234', disabled: false}],
            '.passwords-otp-ap3__copy, .passwords-otp-reveal': [{disabled: false}, {disabled: false}],
            '.passwords-otp-ap3__progress': [{value: 29}],
            '[data-otp-protected]': [{hidden: false}],
        };
        return {id, hidden: false, selectors, querySelectorAll: selector => selectors[selector]};
    }
    const app = root('passwords-otp-app'), dialog = root('passwords-otp-dialog-host'), unrelated = root('other-app');
    const doc = {getElementById: id => [app, dialog, unrelated].find(item => item.id === id)};
    clearSensitiveDom(doc, {inputs: true, codes: true, lock: true});
    for (const current of [app, dialog]) {
        assert.equal(current.selectors['input[data-otp-secret]'][0].value, '');
        assert.equal(current.selectors['.passwords-otp-ap3__code'][0].textContent, '—');
        assert.equal(current.selectors['.passwords-otp-ap3__code'][0].disabled, true);
        assert.ok(current.selectors['.passwords-otp-ap3__copy, .passwords-otp-reveal'].every(b => b.disabled));
        assert.equal(current.selectors['.passwords-otp-ap3__progress'][0].value, 0);
        assert.equal(current.selectors['[data-otp-protected]'][0].hidden, true);
    }
    assert.equal(app.hidden, false, 'the reload/status surface must remain usable');
    assert.equal(dialog.hidden, true);
    assert.equal(unrelated.selectors['input[data-otp-secret]'][0].value, 'SYNTHETIC-SECRET');
    assert.equal(unrelated.selectors['.passwords-otp-ap3__code'][0].textContent, '001234');
    assert.equal(unrelated.selectors['.passwords-otp-ap3__code'][0].disabled, false);
    assert.doesNotThrow(() => clearSensitiveDom({getElementById: () => null}, {inputs: true, codes: true, lock: true}));
});

test('An automatic refresh is single-flight, clears codes and preserves the idle deadline', async t => {
    let now = 0;
    const gate = deferred();
    const f = fixture({now: () => now, refresh: () => gate.promise,
        initialFields: {idlePolicy: {lifetimeMs: 90000, requestsOnly: true}}});
    t.after(() => f.controller.pageHide());
    await f.ready();
    const {ensureAccounts} = f.presenterOptions();
    now = 59999;
    assert.equal(ensureAccounts(), true);
    now++;
    assert.equal(ensureAccounts(), false);
    assert.equal(f.state().otp.rows[0].code, null);
    assert.equal(f.state().refreshing, true);
    await f.controller.refresh();
    await f.controller.openCreate();
    await settle();
    assert.equal(ensureAccounts(), false);
    assert.equal(f.count('probe'), 0);
    assert.equal(f.count('refresh'), 1);
    gate.resolve(snapshot());
    await settle();
    assert.equal(ensureAccounts(), true);
    now = 90000;
    assert.equal(ensureAccounts(), false);
    assert.equal(f.state().status, german('inactive'));
    assert.equal(f.count('close'), 1);
});

test('S04: always-keepalive cannot prevent the five-minute lock despite automatic refreshes', async t => {
    let now = 1000;
    const idlePolicy = readIdlePolicy({'user.session.lifetime': 3600, 'client.session.keepalive': 0});
    const f = fixture({now: () => now, initialFields: {idlePolicy},
        close: () => Promise.reject(new Error('synthetic connection failure'))});
    t.after(() => f.controller.pageHide());
    await f.ready();
    const {ensureAccounts, verifySession} = f.presenterOptions();
    for (let minute = 1; minute <= 4; minute++) {
        now = 1000 + minute * 60000;
        assert.equal(ensureAccounts(), false);
        await settle();
        assert.equal(f.count('refresh'), minute);
        assert.equal(f.state().mode, 'ready');
        assert.equal(await verifySession(), true);
        f.controller.focusLost();
        f.controller.focusChanged();
    }
    now = 1000 + 299999;
    assert.equal(await verifySession(), true);
    assert.equal(f.state().mode, 'ready');
    now++;
    f.controller.copy('synthetic');
    assert.equal(f.state().status, german('inactive'));
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.count('refresh'), 4);
    assert.equal(f.count('close'), 1);
    assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'copy'), false);
    assert.equal(await verifySession(), false);
});

test('S04: a suspended vault cannot reopen after the five-minute bound', async t => {
    let now = 0;
    const idlePolicy = readIdlePolicy({'user.session.lifetime': 3600, 'client.session.keepalive': 0});
    const f = fixture({now: () => now, initialFields: {idlePolicy}});
    t.after(() => f.controller.pageHide());
    await f.ready();
    f.doc.hidden = true;
    f.controller.visibilityChanged();
    f.controller.freeze();
    now = 300000;
    f.doc.hidden = false;
    f.controller.resume();
    f.controller.focusChanged();
    f.controller.toggleCode('synthetic');
    await f.controller.openCreate();
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().status, german('inactive'));
    assert.equal(f.count('close'), 1);
    assert.equal(f.count('refresh'), 0);
    assert.equal(f.count('probe'), 0);
    assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'toggle'), false);
});

test('Hidden vaults do not poll and a short tab switch does not reload the list', async () => {
    let now = 0;
    const f = fixture({now: () => now});
    await f.ready();
    const {ensureAccounts} = f.presenterOptions();
    const visibility = hidden => { f.doc.hidden = hidden; f.controller.visibilityChanged(); };
    visibility(true);
    now += 29999;
    visibility(false);
    assert.equal(ensureAccounts(), true);
    visibility(true);
    now += 90000;
    await f.controller.refresh();
    assert.equal(ensureAccounts(), false);
    assert.equal(f.count('refresh'), 0);
    visibility(false);
    assert.equal(ensureAccounts(), false);
    await settle();
    assert.equal(f.count('refresh'), 1);
    f.controller.pageHide();
});

test('Refresh cannot publish after logout, a stale reply or pagehide', async () => {
    for (const cause of ['before', 'after', 'stale', 'pagehide']) {
        let now = 1000;
        const gate = deferred();
        const f = fixture({now: () => now, refresh: () => gate.promise,
            verify: count => count !== ({before: 4, after: 5})[cause]});
        await f.ready();
        const pending = f.controller.refresh();
        await settle();
        assert.equal(f.count('refresh'), cause === 'before' ? 0 : 1);
        if (cause === 'pagehide') f.controller.pageHide();
        if (cause === 'stale') now += 60000;
        gate.resolve(snapshot());
        await pending;
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.state().snapshot, null);
        assert.deepEqual(f.state().otp, emptyOtp());
        assert.equal(f.state().refreshing, false);
        const message = {pagehide: 'session-ended', stale: 'refresh-failed'}[cause] ?? 'check-failure.response';
        assert.equal(f.state().status, german(message));
    }
});

test('An in-flight create owns its readback, and an automatic list read cannot overlap it', async () => {
    let now = 0;
    const gate = deferred();
    const f = fixture({now: () => now, create: () => gate.promise});
    await f.ready();
    await f.controller.openCreate();
    const pending = f.controller.create(values());
    now = 60000;
    assert.equal(f.presenterOptions().ensureAccounts(), false);
    await f.controller.refresh();
    assert.equal(f.count('refresh'), 0);
    f.session.listedAt = now;
    gate.resolve({snapshot: snapshot(), id: 'created'});
    await pending;
    assert.equal(f.presenterOptions().ensureAccounts(), true);
    assert.equal(f.state().status, german('entry-created'));
    assert.equal(f.count('create'), 1);
    f.controller.pageHide();
});

test('Manual lock clears synchronously, aborts pending refresh and does not wait for upstream close', async () => {
    const gate = deferred(), revocation = deferred();
    const f = fixture({refresh: () => gate.promise, close: () => revocation.promise});
    await f.ready();
    f.controller.filter('synthetic');
    const pending = f.controller.refresh();
    await settle();
    f.controller.lock();
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().query, '');
    assert.equal(f.state().status, german('vault-locked'));
    assert.equal(f.state().statusType, 'info');
    assert.equal(f.state().snapshot, null);
    assert.deepEqual(f.state().otp, emptyOtp());
    assert.deepEqual(f.clears.at(-1), {inputs: true, codes: true, lock: true});
    assert.equal(f.focuses.at(-1), 'reload');
    f.controller.lock();
    f.controller.copy('synthetic');
    f.controller.toggleCode('synthetic');
    assert.equal(f.count('close'), 1);
    assert.equal(f.calls.some(call => ['copy', 'toggle'].includes(call[0])), false);
    gate.resolve(snapshot());
    revocation.reject(new Error('offline'));
    await pending;
    assert.equal(f.state().status, german('vault-locked'));
    assert.equal(f.state().mode, 'locked');
});

test('Manual lock during save retains the uncertain-write warning even after a late success', async () => {
    const gate = deferred();
    const f = fixture({create: () => gate.promise});
    await f.ready();
    await f.controller.openCreate();
    const pending = f.controller.create(values());
    f.controller.lock();
    assert.equal(f.state().createOpen, false);
    assert.equal(f.state().statusType, 'warning');
    gate.resolve({snapshot: snapshot(), id: 'new'});
    await pending;
    assert.equal(f.state().status, german('inactive-create'));
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.count('create'), 1);
});

test('Idle expiry blocks a late copy and clears the UI before upstream close finishes', async () => {
    let now = 1000;
    const close = deferred();
    const f = fixture({initialFields: {idlePolicy: {lifetimeMs: 300000, requestsOnly: false}},
        now: () => now, close: () => close.promise});
    await f.ready();
    now += 299999;
    assert.equal(await f.presenterOptions().verifySession(), true);
    f.controller.focusChanged();
    now++;
    f.controller.copy('synthetic');
    assert.equal(f.state().status, german('inactive'));
    assert.deepEqual(f.state().otp, emptyOtp());
    assert.deepEqual(f.clears.at(-1), {inputs: true, codes: true, lock: true});
    assert.equal(f.count('close'), 1);
    assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'copy'), false);
    f.controller.activity();
    assert.equal(await f.presenterOptions().verifySession(), false);
    close.resolve();
});

test('Only the configured activity extends the idle deadline', async () => {
    for (const requestsOnly of [false, true]) {
        let now = 1000;
        const f = fixture({initialFields: {idlePolicy: {lifetimeMs: 300000, requestsOnly}}, now: () => now});
        await f.ready();
        now += 290000;
        f.controller.activity();
        if (requestsOnly) await f.controller.openCreate();
        now += 290000;
        f.controller.focusChanged();
        assert.equal(f.state().mode, 'ready');
        now += 10000;
        f.controller.focusChanged();
        assert.equal(f.state().status, german('inactive'));
        assert.equal(f.count('close'), 1);
    }
    let now = 1000;
    const f = fixture({initialFields: {idlePolicy: {lifetimeMs: 300000, requestsOnly: true}}, now: () => now});
    await f.ready();
    now += 299999;
    f.controller.activity();
    now++;
    f.controller.focusChanged();
    assert.equal(f.state().status, german('inactive'), 'input alone never extends request-only mode');
});

test('Idle lock while saving preserves the uncertain-write warning and rejects a late success', async () => {
    let now = 1000;
    const gate = deferred();
    const f = fixture({initialFields: {idlePolicy: {lifetimeMs: 300000, requestsOnly: false}},
        now: () => now, create: () => gate.promise});
    await f.ready();
    await f.controller.openCreate();
    const save = f.controller.create(values());
    now += 300000;
    f.controller.visibilityChanged();
    gate.resolve({snapshot: snapshot(), id: 'new'});
    await save;
    assert.equal(f.state().status, german('inactive-create'));
    assert.equal(f.state().createOpen, false);
    assert.equal(f.count('close'), 1);
});

test('Failed Nextcloud checks lock with a specific public cause at each controller stage', async () => {
    for (const [stage, step, reason, status] of [
        ['start', 1, 'network', null], ['unlock', 5, 'timeout', null], ['open', 4, 'identity', 200],
        ['refresh', 5, 'server', 503], ['auto-refresh', 4, 'response', 200],
    ]) {
        let now = 1000;
        const f = fixture({initial: stage === 'unlock' ? 'needs-auth' : 'ready', now: () => now,
            verify: count => {
                if (count === step) throw new SessionCheckFailure(reason, status);
                return true;
            }});
        await f.controller.start();
        if (stage === 'unlock') await f.controller.unlock(auth());
        if (stage === 'open') await f.controller.openCreate();
        if (stage === 'refresh') await f.controller.refresh();
        if (stage === 'auto-refresh') {
            now += 60_000;
            f.presenterOptions().ensureAccounts();
            await settle();
        }
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.state().status, german('check-failure.' + reason));
        assert.equal(f.state().diagnostic, 'session-status / ' + stage + ' / ' + reason + (status ? ' / HTTP ' + status : ''));
        assert.equal(f.count('verify'), step);
        assert.equal(f.state().snapshot, null);
        assert.deepEqual(f.state().otp, emptyOtp());
        f.controller.pageHide();
        assert.equal(f.state().diagnostic, '');
    }
});

test('Diagnostic fields cannot include exception text, arbitrary stages, status strings or credentials', async () => {
    const f = fixture();
    await f.ready();
    const error = new SessionCheckFailure('PRIVATE-REASON', 'PRIVATE-STATUS');
    f.presenterOptions().fatal('PRIVATE-MESSAGE', error, 'PRIVATE-STAGE');
    assert.equal(f.state().diagnostic, 'session-status / check / response');
    assert.doesNotMatch(JSON.stringify(f.state()), /PRIVATE|synthetic|fixture|[a-f0-9]{64}/i);
    f.presenterOptions().fatal('late', new SessionCheckFailure('identity', 200), 'focus');
    assert.equal(f.state().diagnostic, 'session-status / check / response');
});

test('Unknown proof failure before save locks without claiming logout or exposing the exception', async () => {
    const f = fixture({verify: count => {
        if (count === 6) throw new Error('PRIVATE');
        return true;
    }, create: async (input, {verifySession}) => {
        assert.equal(await verifySession(), false);
        throw new SessionFault('auth-required');
    }});
    await f.ready();
    await f.controller.openCreate();
    await f.controller.create(values());
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().status, german('check-failure.response'));
    assert.equal(f.state().diagnostic, 'session-status / save / response');
    assert.equal(f.state().createBlocked, false);
    assert.doesNotMatch(JSON.stringify(f.state()), /PRIVATE/);
});

// Exercise the actual bounded session transport so a synthetic public error
// cannot accidentally stand in for a retryable failure.
const confirmed = () => Response.json({authenticated: true, sessionFingerprint: 'a'.repeat(64)});
const offline = () => { throw new TypeError('PRIVATE'); };
function retryFixture(request, options = {}) {
    const requests = [];
    const f = fixture({...options, request: (url, {signal}) => {
        requests.push(signal);
        return request ? request(requests.length) : confirmed();
    }});
    return {...f, requests};
}

test('Startup retries the timed-out GET once and never repeats bootstrap or begin', async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    const f = retryFixture(n => n === 1 ? new Promise(() => {}) : confirmed());
    const startup = f.controller.start();
    await settle();
    t.mock.timers.tick(5000);
    await settle();
    assert.equal(f.requests[0].aborted, true);
    assert.equal(f.count('bootstrap'), 0);
    t.mock.timers.tick(249);
    await settle();
    assert.equal(f.requests.length, 1);
    t.mock.timers.tick(1);
    await startup;
    assert.equal(f.requests.length, 4, 'three required checks plus exactly one retry');
    assert.equal(f.state().mode, 'ready');
    assert.equal(f.count('bootstrap'), 1);
    assert.equal(f.count('begin'), 1);
    f.controller.pageHide();
});

test('Two body deadlines lock the vault with the timeout cause before any credentials', async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    const f = retryFixture(() => new Response(new ReadableStream({}), {headers: {'content-type': 'application/json'}}));
    const startup = f.controller.start();
    await settle();
    for (const delay of [5000, 250, 5000]) {
        t.mock.timers.tick(delay);
        await settle();
    }
    await startup;
    assert.equal(f.requests.length, 2);
    assert.ok(f.requests.every(signal => signal.aborted));
    assert.equal(f.count('bootstrap'), 0);
    assert.equal(f.state().mode, 'locked');
    assert.equal(f.state().diagnostic, 'session-status / start / timeout');
});

test('Obsolete, hidden, locked or expired checks cannot start a scheduled retry', async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    for (const cause of ['hidden', 'returned', 'lock', 'pagehide', 'expired', 'superseded']) {
        let now = 1000, current = true;
        const f = retryFixture(n => n === 4 ? offline() : confirmed(), {now: () => now,
            initialFields: {idlePolicy: {lifetimeMs: 300000, requestsOnly: true}}});
        await f.ready();
        now += 299999;
        const pending = assert.rejects(f.presenterOptions().verifySession(() => current), {reason: 'network'});
        await settle();
        if (cause === 'hidden' || cause === 'returned') {
            f.doc.hidden = true;
            f.controller.visibilityChanged();
            if (cause === 'returned') {
                f.doc.hidden = false;
                f.controller.visibilityChanged();
            }
        } else if (cause === 'lock') f.controller.lock();
        else if (cause === 'pagehide') f.controller.pageHide();
        else if (cause === 'expired') now++;
        else current = false;
        t.mock.timers.tick(250);
        await pending;
        assert.equal(f.requests.length, 4, cause);
        if (cause === 'expired') assert.equal(f.state().status, german('inactive'));
        if (cause === 'lock') assert.equal(f.state().status, german('vault-locked'));
        f.controller.pageHide();
    }
});

test('An in-flight refresh retry cannot revive the vault or fetch a list after invalidation', async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    for (const cause of ['lock', 'pagehide', 'returned', 'expired']) {
        const gate = deferred();
        let now = 1000;
        const f = retryFixture(n => n === 4 ? offline() : n === 5 ? gate.promise : confirmed(), {now: () => now,
            initialFields: {idlePolicy: {lifetimeMs: 300000, requestsOnly: true}}});
        await f.ready();
        const refresh = f.controller.refresh();
        await settle();
        t.mock.timers.tick(250);
        await settle();
        assert.equal(f.requests.length, 5);
        assert.equal(f.state().otp.rows[0].copyDisabled, true);
        if (cause === 'lock') f.controller.lock();
        if (cause === 'pagehide') f.controller.pageHide();
        if (cause === 'expired') now += 300000;
        if (cause === 'returned') {
            for (const hidden of [true, false]) { f.doc.hidden = hidden; f.controller.visibilityChanged(); }
        } else if (cause !== 'expired') assert.equal(f.requests[4].aborted, true);
        gate.resolve(confirmed());
        await refresh;
        assert.equal(f.count('refresh'), 0, cause);
        assert.equal(f.state().mode, 'locked', cause);
        if (cause === 'expired') assert.equal(f.state().status, german('inactive'));
        if (cause === 'lock') assert.equal(f.state().status, german('vault-locked'));
        if (cause === 'pagehide') assert.equal(f.state().status, german('session-ended'));
        f.controller.pageHide();
    }
});

test('Window blur revokes codes without clearing form inputs or stopping visible list refreshes', async t => {
    let now = 0;
    const f = fixture({now: () => now});
    t.after(() => f.controller.pageHide());
    await f.ready();
    const {ensureAccounts} = f.presenterOptions();
    const before = f.clears.length;
    f.controller.focusLost();
    assert.equal(f.state().otp.rows[0].code, null);
    assert.equal(f.clears.slice(before).some(item => item.inputs), false);
    assert.equal(ensureAccounts(), false);
    now = 60000;
    assert.equal(ensureAccounts(), false);
    await settle();
    assert.equal(f.count('refresh'), 1);
    assert.equal(ensureAccounts(), false, 'a fresh list cannot grant access while unfocused');
    f.controller.focusChanged();
    assert.equal(ensureAccounts(), true);
    assert.equal(f.calls.at(-1), 'focus');
});

test('The full hidden interval counts even across freeze, early focus and repeated visibility events', async t => {
    for (const duration of [29999, 30000]) {
        let now = 1000;
        const f = fixture({now: () => now});
        t.after(() => f.controller.pageHide());
        await f.ready();
        const {ensureAccounts, isHidden} = f.presenterOptions();
        f.doc.hidden = true;
        f.controller.visibilityChanged();
        now += 20000;
        f.controller.freeze();
        f.doc.hidden = false;
        f.controller.focusChanged();
        f.controller.visibilityChanged();
        assert.ok(isHidden());
        assert.equal(ensureAccounts(), false);
        now = 1000 + duration;
        f.controller.resume();
        assert.equal(isHidden(), false);
        assert.equal(ensureAccounts(), duration < 30000);
        await settle();
        assert.equal(f.count('refresh'), Number(duration >= 30000));
    }
});

test('Resume checks inactivity before any refresh, even if timers were suspended', async () => {
    let now = 0;
    const f = fixture({now: () => now, initialFields: {idlePolicy: {lifetimeMs: 60000, requestsOnly: false}}});
    await f.ready();
    f.controller.freeze();
    assert.deepEqual(f.clears.at(-1), {inputs: true, codes: true, background: true});
    assert.equal(f.presenterOptions().ensureAccounts(), false);
    now = 60000;
    f.controller.resume();
    f.controller.focusChanged();
    assert.equal(f.state().status, german('inactive'));
    assert.equal(f.count('close'), 1);
    assert.equal(f.count('refresh'), 0);
    assert.equal(f.count('verify'), 3);
});

test('A busy or unsupported tab cannot make requests, initialize a presenter or auto-retry on focus', async () => {
    for (const result of ['busy', 'unavailable']) {
        let requests = 0;
        const f = fixture({reserveTab: async () => { requests++; return result; }});
        await f.controller.start();
        f.controller.focusChanged();
        f.controller.visibilityChanged();
        f.controller.resume();
        await f.controller.start();
        assert.equal(requests, 1);
        assert.deepEqual(f.calls, []);
        assert.equal(f.state().mode, result === 'busy' ? 'blocked' : 'locked');
        assert.equal(f.state().status, german(result === 'busy' ? 'tab-busy' : 'tab-unavailable'));
        assert.equal(f.state().canReload, true);
        f.controller.pageHide();
    }
});

test('Document exit and render failure prevent a delayed grant from bootstrapping', async () => {
    for (const stop of ['pageHide', 'fail']) {
        const gate = deferred();
        const f = fixture({reserveTab: () => gate.promise});
        const start = f.controller.start();
        f.controller[stop]();
        gate.resolve('held');
        await start;
        assert.equal(f.state().mode, 'locked');
        assert.deepEqual(f.calls, []);
        f.controller.pageHide();
    }
});

test('The tab survives suspension and vault lock, then releases only after local cleanup on exit', async () => {
    let life;
    const events = [];
    const f = fixture({reserveTab: async (_url, _page, signal) => {
        life = signal;
        life.addEventListener('abort', () => events.push('release'));
        return 'held';
    }, clear: event => { if (event.lock) events.push('clear'); }});
    await f.ready();
    f.controller.freeze();
    assert.equal(life.aborted, false);
    f.controller.resume();
    f.controller.lock();
    assert.equal(life.aborted, false);
    f.controller.pageHide();
    f.controller.pageShow({persisted: true});
    await f.controller.start();
    assert.deepEqual(events.slice(0, 3), ['clear', 'clear', 'release']);
    assert.equal(f.count('bootstrap'), 1);
    assert.equal(f.state().mode, 'locked');
});

test('Unexpected loss stops a live vault and preserves the warning during an unconfirmed save', async () => {
    for (const saving of [false, true]) {
        let lose;
        const gate = deferred();
        const f = fixture({reserveTab: async (_url, _page, _signal, onLost) => {
            lose = onLost;
            return 'held';
        }, create: () => gate.promise});
        await f.ready();
        if (saving) await f.controller.openCreate();
        const pending = saving && f.controller.create(values());
        lose();
        assert.equal(f.state().mode, 'locked');
        assert.equal(f.state().otp.rows.length, 0);
        assert.equal(f.count('close'), 1);
        gate.resolve({snapshot: snapshot(), id: 'new'});
        await pending;
        assert.equal(f.state().status, german(saving ? 'inactive-create' : 'tab-lost'));
        assert.equal(f.count('create'), Number(saving));
        f.controller.pageHide();
    }
});
