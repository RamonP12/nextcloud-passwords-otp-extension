import {validateBootstrapUrl} from '../ap1/bootstrap.mjs';

// Web Locks already partition by origin. Scope the public name to the
// installation path, including when Nextcloud rewrites away index.php.
function lockName(bootstrapUrl, pageUrl) {
    const {pathname} = new URL(validateBootstrapUrl(bootstrapUrl, pageUrl));
    const path = pathname.replace(/\/index\.php\/apps\//, '/apps/');
    const suffix = '/apps/passwords_otp/bootstrap';
    if (!path.endsWith(suffix)) throw new Error('invalid-otp-path');
    return 'passwords_otp:' + path.slice(0, -suffix.length) + '/';
}

/** Report the decision immediately. The browser request itself stays pending
 * until the document leaves, even while the vault is closed or suspended. */
export function reserveOtpTab(bootstrapUrl, pageUrl, lifetime, onLost, browser = globalThis.navigator) {
    return new Promise(resolve => {
        if (lifetime.aborted) return resolve('unavailable');
        let held = false;
        const finished = () => {
            if (held && !lifetime.aborted) onLost();
            resolve('unavailable');
        };
        try {
            const name = lockName(bootstrapUrl, pageUrl);
            const request = browser.locks.request(name, {mode: 'exclusive', ifAvailable: true}, lock => {
                if (lifetime.aborted) return;
                if (lock === null) return resolve('busy');
                if (lock?.name !== name || lock.mode !== 'exclusive') return;
                held = true;
                resolve('held');
                return new Promise(release => lifetime.addEventListener('abort', () => release(), {once: true}));
            });
            // A rejected request after acquisition means ownership was lost.
            request.then(finished, finished);
        } catch {
            // Includes unavailable or policy-restricted browser APIs.
            finished();
        }
    });
}
