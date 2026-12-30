import {OtpVaultSession, SessionFault} from '../ap1/session.mjs';
import {loadBootstrap} from '../ap1/bootstrap.mjs';
import {boundedRequest} from '../ap1/network.mjs';
import {makeSessionCheck, mayRetrySessionCheck, SessionCheckFailure} from '../ap9/session-check.mjs';
import {TotpPresenter} from '../ap3/ui.mjs';
import {createErrorMessage, messageFor, safeCreateErrorCode} from './messages.mjs';
import {englishText} from '../l10n/translator.mjs';
import {reserveOtpTab} from './tab-lock.mjs';

const LIST_LIFETIME_MS = 60_000;
const BACKGROUND_LIMIT_MS = 30_000;
const SESSION_RETRY_DELAY_MS = 250;
const checkStages = new Set(['start', 'unlock', 'refresh', 'auto-refresh', 'open', 'save', 'focus', 'return', 'codes']);

/** Application lifecycle, independent of Vue. Only public display state leaves
 * this closure. Never put the session, client, keys or credential objects in a
 * reactive proxy/store: the domain classes use native private fields.
 */
export function createOtpController({config, pageUrl, doc, getRequestToken, fetcher,
    createClient, sodiumReady, publish = () => {}, clear = () => {}, focus = () => {}, t = englishText,
    createSession = client => new OtpVaultSession(client, {now}),
    createPresenter = options => new TotpPresenter(options),
    bootstrap = loadBootstrap, checkSession = makeSessionCheck, reserveTab = reserveOtpTab, now = Date.now} = {}) {
    let session = null, presenter = null, started = false, ended = false, pageHidden = false;
    const pageAbort = new AbortController();
    // Locking the vault aborts requests but keeps this document's reservation.
    const tabLifetime = new AbortController();
    let state = {mode: 'loading', focused: doc.hasFocus?.() !== false, status: t('checking-session'), statusType: 'info',
        diagnostic: '', snapshot: null, otp: {state: 'locked', rows: [], notice: ''}, query: '', feedback: '',
        canReload: false, refreshing: false, unlockBusy: false, unlockError: '', createOpening: false,
        createOpen: false, createBusy: false, createError: '', createBlocked: false};
    let checkNextcloud = async () => false;
    let idlePolicy = null, idleTimer, lastActivity;
    let hiddenAt = doc.hidden ? now() : null, refreshOnReturn = false, visibilityEpoch = 0;
    let frozen = false;
    // Browsers may deliver focus before visibilitychange. Do not release
    // codes until the return has accounted for the entire hidden interval.
    const hidden = () => doc.hidden || frozen || hiddenAt !== null || pageHidden;
    // Retry just this GET. Its caller can be in the middle of a one-use save.
    async function verifySession(isCurrent = () => true) {
        if (!checkIdle()) return false;
        const owner = session, epoch = visibilityEpoch, startedVisible = !hidden();
        const retryCurrent = () => startedVisible && !hidden() && epoch === visibilityEpoch
            && owner === session && isCurrent();
        let retryCause;
        for (let attempt = 1; ; attempt++) {
            try {
                if (await checkNextcloud() !== true) throw new SessionCheckFailure('response');
            } catch (error) {
                if (!(error instanceof SessionCheckFailure)) throw new SessionCheckFailure('response');
                if (!mayRetrySessionCheck(error, attempt) || !checkIdle() || !retryCurrent()) throw error;
                retryCause = error;
                await new Promise(resolve => setTimeout(resolve, SESSION_RETRY_DELAY_MS));
                if (!checkIdle() || !retryCurrent()) throw error;
                continue;
            }
            if (!checkIdle()) return false;
            // A tab hidden and restored while the retry ran cannot use its success.
            if (retryCause && !retryCurrent()) throw retryCause;
            return true;
        }
    }
    const update = patch => { state = {...state, ...patch}; publish(state); };
    const active = () => !ended && !pageHidden && !session?.disposed;
    const ready = activity => checkIdle(activity) && session?.state === 'ready';

    function scheduleIdle() {
        clearTimeout(idleTimer);
        if (!idlePolicy) return;
        const delay = idlePolicy.lifetimeMs - (now() - lastActivity);
        idleTimer = setTimeout(() => { if (checkIdle()) scheduleIdle(); }, Math.min(delay, 2147483647));
    }
    function checkIdle(activity) {
        if (!active()) return false;
        if (!idlePolicy) return true;
        const elapsed = now() - lastActivity;
        if (elapsed < 0 || elapsed >= idlePolicy.lifetimeMs) {
            // An already dispatched Save may have committed despite aborting its response.
            fail(t(state.createBusy ? 'inactive-create' : 'inactive'), true);
            return false;
        }
        if (activity === 'passwords' || (activity === 'input' && !idlePolicy.requestsOnly)) {
            lastActivity = now();
            scheduleIdle();
        }
        return true;
    }
    function closeSession() {
        try { void Promise.resolve(session?.close()).catch(() => {}); }
        catch (_) { session?.dispose(); }
    }

    function lockUi(message, statusType = 'error', diagnostic = '') {
        // Direct clearing is necessary before a queued Vue render or a BFCache
        // snapshot. Vue state is cleared too; the DOM is never a source of truth.
        try { clear({inputs: true, codes: true, lock: true}); }
        finally {
            update({mode: 'locked', snapshot: null, otp: {state: 'locked', rows: [], notice: ''},
                query: '', feedback: '', refreshing: false, createOpen: false, createBusy: false, createOpening: false,
                unlockBusy: false, unlockError: '', createError: '', canReload: true,
                status: message, statusType, diagnostic});
        }
    }
    function fail(message, close = false, statusType = 'error', diagnostic = '') {
        // The first terminal cause wins. A late async rejection must not replace
        // an uncertainty/rate-limit warning or revive a BFCache-restored page.
        if (ended) return;
        ended = true;
        clearTimeout(idleTimer);
        pageAbort.abort();
        try { if (close) closeSession(); else session?.dispose(); }
        finally {
            try { presenter?.dispose(); }
            finally { lockUi(message, statusType, diagnostic); }
        }
    }
    function lock() {
        if (ended || state.mode !== 'ready') return;
        // A dispatched save may have reached Passwords despite local cancellation.
        if (state.createBusy) fail(t('inactive-create'), true, 'warning');
        else fail(t('vault-locked'), true, 'info');
        focus('reload');
    }
    function failCheck(error, stage, uncertain = false) {
        // Construct only a selectable, local support string. No upstream text,
        // account, URL, session identifier or error object enters display state.
        const phase = checkStages.has(stage) ? stage : 'check';
        const diagnostic = ['session-status', phase, error.reason,
            error.status && 'HTTP ' + error.status].filter(Boolean).join(' / ');
        const message = t('check-failure.' + error.reason);
        if (uncertain) update({createBlocked: true});
        fail(uncertain ? createErrorMessage('create-uncertain', t) + ' ' + message : message,
            false, 'error', diagnostic);
    }
    async function requireSession(stage) {
        let valid;
        try { valid = await verifySession(); }
        catch (error) {
            if (error instanceof SessionCheckFailure) failCheck(error, stage);
            throw error;
        }
        if (!active() || valid !== true) {
            try { session?.dispose(); }
            finally { throw new SessionFault('auth-required'); }
        }
    }
    function showResult(snapshot) {
        if (!checkIdle()) return;
        const authorized = snapshot.state === 'ready';
        if (authorized && state.mode !== 'ready') {
            idlePolicy = snapshot.idlePolicy;
            lastActivity = now();
            scheduleIdle();
        }
        update({mode: snapshot.state, snapshot, refreshing: false, query: authorized ? state.query : '',
            status: authorized ? t('accounts-loaded') : t('additional-authentication'),
            statusType: 'info', unlockError: ''});
        presenter.render(snapshot, state.query);
        if (snapshot.state === 'needs-auth') {
            if (snapshot.needsToken && !snapshot.providers.some(provider => provider.supported)) {
                fail(t('configured-factor-unsupported'));
            } else focus(snapshot.needsChallenge ? 'master' : 'token');
        }
    }
    // Account age starts when the list is requested, before decryption.
    function freshList() {
        const age = now() - session.listedAt;
        return Number.isFinite(session.listedAt) && age >= 0 && age < LIST_LIFETIME_MS;
    }
    // Called synchronously on the presenter's clock, on resume, after signing
    // and before copying. A throttled timer must never grant extra copy time.
    function ensureAccounts() {
        if (!ready() || hidden() || state.refreshing || state.createBusy || state.createOpening) return false;
        // A visible, unfocused window still tracks revocations every minute.
        if (!refreshOnReturn && freshList()) return state.focused;
        void refreshAccounts(false);
        return false;
    }
    async function refreshAccounts(manual) {
        if (hidden() || state.refreshing || state.createBusy || state.createOpening
                || !ready(manual ? 'passwords' : undefined)) return;
        try {
            update({refreshing: true, feedback: ''});
            presenter.invalidateCodes();
            await requireSession(manual ? 'refresh' : 'auto-refresh');
            if (hidden()) {
                refreshOnReturn = true;
                update({refreshing: false});
                return;
            }
            refreshOnReturn = false;
            const snapshot = await session.refreshAccounts();
            await requireSession(manual ? 'refresh' : 'auto-refresh');
            // Do not retry an already stale reply in a loop.
            if (!freshList()) {
                fail(t('refresh-failed'), true);
                return;
            }
            showResult(snapshot);
            if (manual && !ended) update({status: t('accounts-refreshed'), statusType: 'success'});
        } catch (error) {
            if (ended) return;
            fail(error?.code === 'auth-rate-limited' ? messageFor(error.code, t) : t('refresh-failed'), true);
        }
    }
    function createFailure(error) {
        if (ended || pageHidden) return;
        // Preserve the more precise API expiry/rate-limit messages even when
        // the domain session already disposed itself during the failed probe.
        if (['passwords-session-expired', 'auth-rate-limited', 'create-uncertain'].includes(error?.code)) {
            if (error.code === 'create-uncertain') update({createBlocked: true});
            fail(createErrorMessage(error.code, t));
        } else if (session?.disposed || ['auth-required', 'auth-invalid', 'disposed'].includes(error?.code)) {
            fail(t('session-error.auth-required'));
        } else if (state.createOpen) {
            // Unknown exception details may contain upstream or input data.
            // Only our finite public error vocabulary may reach Vue state.
            update({createError: safeCreateErrorCode(error?.code)});
            focus(error?.code === 'create-invalid-secret' ? 'secret' : 'create-error');
        } else {
            update({status: t('api-check-failed'), statusType: 'warning'});
        }
    }
    async function start() {
        if (started || ended) return;
        started = true;
        publish(state);
        try {
            if (config?.status !== 'ready') {
                fail(t('integration-unavailable'));
                return;
            }
            const reservation = await reserveTab(config.bootstrapUrl, pageUrl, tabLifetime.signal,
                () => fail(t(state.createBusy ? 'inactive-create' : 'tab-lost'), true));
            if (ended || pageHidden) return;
            if (reservation === 'busy') {
                ended = true;
                update({mode: 'blocked', status: t('tab-busy'), statusType: 'warning', canReload: true});
                return;
            }
            if (reservation !== 'held') {
                fail(t('tab-unavailable'));
                return;
            }
            checkNextcloud = checkSession(config, pageUrl, fetcher, {signal: pageAbort.signal});
            presenter = createPresenter({verifySession, ensureAccounts, now, t, isHidden: hidden,
                publish: otp => {
                    if (ended || pageHidden || (idlePolicy && !checkIdle())) return;
                    const nextRows = new Map(otp.rows.map(row => [row.account.id, row]));
                    // Only erase a previously visible code when it is revoked.
                    // Initial null rows and a later account being calculated
                    // must not repeatedly scrub other, already valid codes.
                    if (state.otp.rows.some(row => row.code !== null
                            && (nextRows.get(row.account.id)?.code == null
                                || (row.revealed && !nextRows.get(row.account.id)?.revealed)))) clear({codes: true});
                    update({otp});
                },
                notify: feedback => { if (checkIdle()) update({feedback}); },
                fatal: (message, error, stage) => {
                    if (error instanceof SessionCheckFailure) failCheck(error, stage, state.createBusy);
                    else fail(message);
                }});
            await boundedRequest({}, () => sodiumReady(), {timeoutMs: 15000, signal: pageAbort.signal});
            await requireSession('start');
            const validated = await bootstrap(config, pageUrl, getRequestToken, fetcher, pageAbort.signal);
            try {
                if (!active()) throw new SessionFault('disposed');
                session = createSession(createClient(validated));
            } finally { validated.token = ''; validated.user = ''; }
            presenter.setSession(session);
            await requireSession('start');
            const result = await session.begin();
            await requireSession('start');
            showResult(result);
        } catch (error) {
            if (!ended && !pageHidden) fail(messageFor(error?.code, t));
            else session?.dispose();
        }
    }
    async function unlock(auth) {
        if (!active() || state.unlockBusy || session?.state !== 'needs-auth') {
            auth.password = ''; auth.otpCode = '';
            return;
        }
        // Own the short-lived request values before a UI reset or a duplicate
        // submit can mutate the caller's object while session checks are pending.
        const credentials = {password: auth.password, providerId: auth.providerId, otpCode: auth.otpCode};
        auth.password = ''; auth.otpCode = '';
        try {
            clear({inputs: true});
            update({unlockBusy: true, unlockError: '', statusType: 'info',
                status: t('vault-opening')});
            await requireSession('unlock');
            const updated = await session.unlock(credentials);
            await requireSession('unlock');
            showResult(updated);
        } catch (error) {
            if (ended || pageHidden) return;
            if (error?.code === 'invalid-master-key' && active() && session.state === 'needs-auth') {
                update({unlockError: error.code, status: messageFor(error.code, t), statusType: 'warning'});
                focus('master');
            } else fail(messageFor(error?.code, t));
        } finally {
            credentials.password = ''; credentials.otpCode = '';
            auth.password = ''; auth.otpCode = '';
            clear({inputs: true});
            if (!ended) update({unlockBusy: false});
        }
    }
    async function openCreate() {
        if (state.refreshing || state.createOpen || state.createBusy || state.createOpening || state.createBlocked || !ready('passwords')) return;
        presenter.clearCodes();
        update({createOpening: true});
        try {
            await requireSession('open');
            await session.assertCreateAccess();
            await requireSession('open');
            if (!ready() || state.createBlocked) return;
            update({createOpen: true, createError: ''});
            focus('label');
        } catch (error) { createFailure(error); }
        finally { if (!ended) update({createOpening: false}); }
    }
    function closeCreate() {
        if (ended || pageHidden || state.createBusy) return false;
        clear({inputs: true});
        update({createOpen: false, createError: ''});
        if (ready()) focus('create');
        return true;
    }
    async function create(values) {
        if (state.refreshing || !state.createOpen || state.createBusy || state.createBlocked || !ready('passwords')) {
            values.password = ''; values.secret = '';
            return;
        }
        const requestValues = {label: values.label, username: values.username,
            password: values.password, secret: values.secret, shortSecretConfirmed: values.shortSecretConfirmed === true,
            profile: values.profile, importConfirmed: values.importConfirmed === true};
        values.password = ''; values.secret = '';
        // The domain owns the POST boundary. Keep this failure local to the
        // current save until we know whether the write may have committed.
        let checkFailure;
        const verifySave = async () => {
            try { return await verifySession(); }
            catch (error) {
                if (error instanceof SessionCheckFailure) checkFailure = error;
                return false;
            }
        };
        try {
            clear({inputs: true});
            update({createBusy: true, createError: ''});
            // The verified create readback replaces the same account/key map.
            presenter.invalidateCodes();
            const created = await session.createNewOtp(requestValues, {verifySession: verifySave});
            if (!ready()) return;
            update({createOpen: false, createBusy: false});
            showResult(created.snapshot);
            update({status: t('entry-created'), statusType: 'success'});
            focus('create');
        } catch (error) {
            if (checkFailure && !ended) failCheck(checkFailure, 'save', error?.code === 'create-uncertain');
            else createFailure(error);
        } finally {
            requestValues.password = ''; requestValues.secret = '';
            values.password = ''; values.secret = '';
            clear({inputs: true});
            if (!ended) update({createBusy: false});
        }
    }
    function filter(query) {
        if (!ready()) return;
        update({query, feedback: ''});
        presenter.filter(query);
    }
    function pageHide() {
        if (pageHidden) return;
        pageHidden = true;
        ended = true;
        clearTimeout(idleTimer);
        pageAbort.abort();
        try { presenter?.dispose(); }
        finally {
            try { lockUi(t('session-ended')); }
            finally {
                // Local invalidation occurs synchronously inside close(); the
                // network revocation remains best effort during navigation.
                try { closeSession(); }
                finally { tabLifetime.abort(); }
            }
        }
    }
    function pageShow(event) {
        if (event.persisted) {
            pageHide();
            pageHidden = false;
            lockUi(t('session-ended'));
        }
    }
    function visibilityChanged() {
        if (!checkIdle()) return;
        if (doc.hidden || frozen) {
            if (hiddenAt === null) visibilityEpoch++;
            hiddenAt ??= now();
            clear({inputs: true, codes: true, background: true});
        } else if (hiddenAt !== null) {
            const elapsed = now() - hiddenAt;
            if (elapsed < 0 || elapsed >= BACKGROUND_LIMIT_MS) refreshOnReturn = true;
            hiddenAt = null;
            update({focused: doc.hasFocus?.() ?? state.focused, feedback: ''});
        }
        presenter?.visibilityChanged();
    }
    function focusLost() {
        if (!checkIdle()) return;
        // A window switch alone must not erase an unfinished form.
        presenter?.invalidateCodes();
        update({focused: false, feedback: ''});
    }
    function focusChanged() {
        if (!checkIdle()) return;
        update({focused: true, feedback: ''});
        presenter?.focusChanged();
    }
    return {
        activity: () => checkIdle('input'),
        start, unlock, lock, openCreate, closeCreate, create, filter, pageHide, pageShow,
        focusLost, focusChanged, visibilityChanged,
        freeze: () => { frozen = true; visibilityChanged(); },
        resume: () => { frozen = false; visibilityChanged(); },
        toggleCode: id => { if (ready() && !state.createOpen && !state.createOpening) presenter.toggleCode(id); },
        refresh: () => refreshAccounts(true),
        copy: id => { if (ready() && !state.createOpen && !state.createOpening) presenter.copy(id); },
        fail: () => fail(t('interface-failed')),
    };
}
