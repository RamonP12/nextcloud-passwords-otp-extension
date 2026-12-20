import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTotpLink} from '../../src/ap12/otpauth.mjs';
import {buildNewOtpValues} from '../../src/ap12/create.mjs';
import {parseOtpCustomFields} from '../../src/ap2/parser.mjs';
import {fixture, synthetic} from './helpers.mjs';

const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const base = 'otpauth://totp/';
const link = base + 'Z%C3%BCrich%3A%20user%2B2%40example.org?secret=' + key.toLowerCase()
    + '&issuer=Z%C3%BCrich&algorithm=SHA256&digits=8&period=45';
const expected = {issuer: 'Zürich', accountName: 'user+2@example.org', algorithm: 'sha256', digits: 8, period: 45};

test('Decode one TOTP link once, keeping secrets out of the review metadata', () => {
    assert.deepEqual(parseTotpLink(link), {secret: key, profile: expected});
    const bare = base + 'user+1?secret=' + key;
    const parsed = parseTotpLink(bare);
    assert.deepEqual(parsed.profile, {issuer: null, accountName: 'user+1', algorithm: 'sha1', digits: 6, period: 30});
    const entry = buildNewOtpValues({...parsed, importConfirmed: true, password: 'test'});
    assert.equal(entry.label, 'user+1');
    assert.equal(parseOtpCustomFields(entry.customFields).otp.issuer, null);
    assert.equal(parseTotpLink(bare + '&issuer=A%2520B').profile.issuer, 'A%20B');
    assert.equal(parseTotpLink(base + 'A:user?secret=' + key + '&algorithm=sha512').profile.algorithm, 'sha512');
});

test('Reject malformed, ambiguous, unsafe or unsupported provisioning links without echoing input', () => {
    const suffix = '?secret=' + key, bare = base + 'a' + suffix;
    for (const input of [null, {}, '', link.replace('totp', 'hotp'), link.replace('otpauth', 'https'),
        link.replace('totp', 'me@totp'), link.replace('totp', 'totp:80'), link + '#', link + '&image=https://other.invalid',
        ...['', 'a:', ':b', 'a:b:c', 'x/y', '..', '%ff', '%0Auser', '%E2%80%AEuser', 'a'.repeat(161)].map(x => base + x + suffix),
        base + 'a?issuer=b', base + 'a?secret=JBSWY3DP', base + 'a?secret=' + key + '0',
        link.replace('&issuer=Z%C3%BCrich', '&issuer=other'),
        ...['secret=' + key, '%73ecret=' + key, 'counter=0', 'issuer=', 'period=1', 'period=0', 'period=NaN',
            'period=2147483648', 'period=1e2', 'period=3.5', 'digits=7', 'digits=06', 'algorithm=MD5',
            'algorithm=', 'algorithm=sha1&ALGORITHM=sha512'].map(param => bare + '&' + param)]) {
        assert.equal(parseTotpLink(input), null);
    }
});

for (const mode of [0, 1]) test('Import needs review and persists the exact profile through create and readback, CSE ' + mode, async () => {
    const f = fixture({mode, challenge: !!mode});
    await f.ready();
    const form = {...synthetic(), ...parseTotpLink(link)};
    const options = {verifySession: async () => true}, before = f.calls.length;
    for (const input of [form, {...form, importConfirmed: 1}, {...form, importConfirmed: true, profile: {...expected, digits: 7}}]) {
        await assert.rejects(f.session.createNewOtp(input, options), {code: 'create-invalid-import'});
    }
    const short = {...form, importConfirmed: true, secret: 'JBSWY3DPEHPK3PXP'};
    await assert.rejects(f.session.createNewOtp(short, options), {code: 'create-confirm-short-secret'});
    assert.equal(f.calls.length, before);
    const input = {...form, profile: {...form.profile}, importConfirmed: true};
    const pending = f.session.createNewOtp(input, options);
    input.profile.algorithm = 'sha1';
    input.profile.accountName = 'changed';
    input.secret = 'AAAAAAAAAAAAAAAA';
    const result = await pending;
    assert.equal(f.writes().length, 1);
    const data = f.writes()[0].data;
    assert.doesNotMatch(JSON.stringify(data), /otpauth:|importConfirmed|shortSecretConfirmed|profile/);
    const otp = parseOtpCustomFields(data.customFields.replace(/^enc:/, '')).otp;
    assert.deepEqual(otp, {...expected, type: 'totp', secret: key});
    const [account] = result.snapshot.otpAccounts;
    assert.equal(account.title, expected.issuer);
    assert.equal(account.username, expected.accountName);
    assert.equal(account.period, 45);
    assert.equal(account.algorithm, 'sha256');
    assert.equal((await f.session.totpFor(result.id, 59000)).code.length, 8);
    assert.ok(!JSON.stringify(result).includes(key));
    f.session.dispose();
});

test('A readback that resets imported settings to defaults is an uncertain write', async () => {
    const f = fixture({afterCommit: record => { record.customFields = record.customFields.replace('sha256', 'sha1'); }});
    await f.ready();
    await assert.rejects(f.session.createNewOtp({...synthetic(), ...parseTotpLink(link), importConfirmed: true},
        {verifySession: async () => true}), {code: 'create-uncertain'});
    assert.equal(f.writes().length, 1);
    assert.equal(f.session.disposed, true);
});
