import {normalizeBase32Secret} from '../ap2/parser.mjs';

const fields = new Set(['secret', 'issuer', 'algorithm', 'digits', 'period']);
const safeName = value => typeof value === 'string' && value.length > 0 && value.length <= 160
    && value === value.trim() && !/[:\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);

export function validImportProfile(profile) {
    return profile != null && safeName(profile.accountName)
        && (profile.issuer === null || safeName(profile.issuer))
        && ['sha1', 'sha256', 'sha512'].includes(profile.algorithm)
        && [6, 8].includes(profile.digits)
        // The presenter blocks reveal/copy in the final 2.5 seconds.
        && Number.isInteger(profile.period) && profile.period >= 3 && profile.period <= 2_147_483_647;
}

/** Parse one provisioning URI as data. Never navigate, fetch or echo the input.
 * Split before decoding to reject extra paths, duplicate fields and invalid UTF-8.
 */
export function parseTotpLink(input) {
    if (typeof input !== 'string' || input.length > 8192 || /[\p{Cc}\p{Cf}\\#]/u.test(input)) return null;
    const match = /^otpauth:\/\/totp\/([^/?]+)\?([^?]+)$/i.exec(input.trim());
    if (!match) return null;
    try {
        const label = decodeURIComponent(match[1]);
        if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(label)) return null;
        const parts = label.split(':').map(part => part.trim());
        if (parts.length > 2 || parts.some(part => !safeName(part) || part === '.' || part === '..')) return null;
        const params = new Map();
        for (const pair of match[2].split('&')) {
            const separator = pair.indexOf('=');
            if (separator < 1) return null;
            const name = decodeURIComponent(pair.slice(0, separator)).toLowerCase();
            const value = decodeURIComponent(pair.slice(separator + 1));
            if (!fields.has(name) || params.has(name) || !value) return null;
            params.set(name, value);
        }
        const prefix = parts.length === 2 ? parts[0] : null;
        const issuer = params.get('issuer') ?? prefix;
        if (prefix && prefix !== issuer) return null;
        const raw = params.get('secret');
        if (!raw || !/^[a-zA-Z2-7]+=*$/.test(raw)) return null;
        const secret = normalizeBase32Secret(raw, {minBytes: 10});
        const digits = params.get('digits') ?? '6', period = params.get('period') ?? '30';
        if (!secret || !/^[68]$/.test(digits) || !/^[1-9]\d{0,9}$/.test(period)) return null;
        const profile = {issuer, accountName: parts.at(-1), algorithm: (params.get('algorithm') ?? 'SHA1').toLowerCase(),
            digits: Number(digits), period: Number(period)};
        return validImportProfile(profile) ? {secret, profile: Object.freeze(profile)} : null;
    } catch (_) { return null; }
}
