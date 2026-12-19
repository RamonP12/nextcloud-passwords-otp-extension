import {boundedRequest, NetworkFault} from '../ap1/network.mjs';
const reasons = new Set(['unauthenticated', 'identity', 'network', 'timeout', 'response', 'denied', 'limited', 'server']);

/** Only public categories and HTTP status numbers may cross this boundary. */
export class SessionCheckFailure extends Error {
    constructor(reason, status) {
        super('session-check-failed');
        this.reason = reasons.has(reason) ? reason : 'response';
        this.status = Number.isInteger(status) && status >= 100 && status <= 599 ? status : null;
        Object.freeze(this);
    }
    // Keep policy independent of localized messages and HTTP transport details.
    get outcome() {
        if (this.reason === 'unauthenticated' || this.reason === 'identity') return 'invalid';
        if (this.reason === 'denied') return 'denied';
        return 'unverified';
    }
}

async function validateResponse(response, fingerprint) {
    const status = response?.status;
    if (status === 401) throw new SessionCheckFailure('unauthenticated', status);
    // Older servers returned a blanket 403 + authenticated:false even on
    // dependency errors. A refusal alone cannot establish a logout.
    if (status === 403) throw new SessionCheckFailure('denied', status);
    if (status === 429) throw new SessionCheckFailure('limited', status);
    if (status >= 500) throw new SessionCheckFailure('server', status);
    const mime = response?.headers?.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (status !== 200 || !response.ok || mime !== 'application/json') {
        throw new SessionCheckFailure('response', status);
    }
    let data;
    try { data = await response.json(); }
    catch (error) { throw new SessionCheckFailure(error instanceof TypeError ? 'network' : 'response', status); }
    if (data?.authenticated === false && !Object.hasOwn(data, 'sessionFingerprint')) {
        throw new SessionCheckFailure('unauthenticated', status);
    }
    if (data?.authenticated !== true
            || typeof data.sessionFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(data.sessionFingerprint)) {
        throw new SessionCheckFailure('response', status);
    }
    if (data.sessionFingerprint !== fingerprint) throw new SessionCheckFailure('identity', status);
    return true;
}

/** The marker binds a page to its original login; it is not a bearer credential. */
export function makeSessionCheck(initial, pageUrl, requester = fetch, {timeoutMs = 5000} = {}) {
    if (!initial || initial.status !== 'ready' || typeof initial.sessionFingerprint !== 'string'
            || !/^[0-9a-f]{64}$/.test(initial.sessionFingerprint)) {
        throw new Error('invalid-session-check-config');
    }
    const page = new URL(pageUrl), candidate = new URL(initial.sessionStatusUrl || '', page);
    const normalize = path => path.replace(/\/index\.php\/apps\//, '/apps/');
    const pagePath = normalize(page.pathname), expected = (pagePath.endsWith('/') ? pagePath : pagePath + '/') + 'session-status';
    if (page.protocol !== 'https:' || page.username || page.password || candidate.protocol !== 'https:'
            || candidate.origin !== page.origin || candidate.username || candidate.password || candidate.search || candidate.hash
            || normalize(candidate.pathname) !== expected) throw new Error('invalid-session-check-url');
    const fingerprint = initial.sessionFingerprint;
    const requestOwner = {};
    return async () => {
        try {
            return await boundedRequest(requestOwner, async signal => {
                const response = await requester(candidate.href, {method: 'GET', credentials: 'same-origin', mode: 'same-origin',
                    redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
                    headers: {Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest'}, signal});
                return validateResponse(response, fingerprint);
            }, {timeoutMs});
        } catch (error) {
            if (error instanceof SessionCheckFailure) throw error;
            throw new SessionCheckFailure(error instanceof NetworkFault && error.code === 'request-timeout'
                ? 'timeout' : 'network');
        }
    };
}
