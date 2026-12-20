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

// A public diagnostic such as "network" also covers aborts and unexpected
// exceptions. Only the session-status transport can mark a retry candidate.
class RetryCandidate extends SessionCheckFailure {}

/** First attempt is 1. The caller must also check the vault and page lifecycle. */
export function mayRetrySessionCheck(error, attempt) {
    return attempt === 1 && error instanceof RetryCandidate;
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
export function makeSessionCheck(initial, pageUrl, requester = fetch, {timeoutMs = 5000, signal: pageSignal} = {}) {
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
                let response;
                try {
                    response = await requester(candidate.href, {method: 'GET', credentials: 'same-origin', mode: 'same-origin',
                        redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
                        headers: {Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest'}, signal});
                } catch (error) {
                    // Fetch reports transport failures as TypeError. A response
                    // body error or an explicit cancellation is not eligible.
                    if (!signal.aborted && error instanceof TypeError) throw new RetryCandidate('network');
                    if (error instanceof SessionCheckFailure) throw error;
                    throw new SessionCheckFailure('network');
                }
                return validateResponse(response, fingerprint);
            }, {timeoutMs, signal: pageSignal});
        } catch (error) {
            if (error instanceof SessionCheckFailure) throw error;
            if (error instanceof NetworkFault && error.code === 'request-timeout') throw new RetryCandidate('timeout');
            throw new SessionCheckFailure('network');
        }
    };
}
