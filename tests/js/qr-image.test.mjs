import test from 'node:test';
import assert from 'node:assert/strict';
import encodeQR from 'qr';
import {decodeTotpPixels, readQrImage} from '../../src/ap12/qr-image.mjs';
import {parseOtpCustomFields} from '../../src/ap2/parser.mjs';
import {fixture, synthetic} from './helpers.mjs';

const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const link = 'otpauth://totp/Example%3Aalice%2B1?secret=' + key + '&issuer=Example&algorithm=SHA256&digits=8&period=45';
const profile = {issuer: 'Example', accountName: 'alice+1', algorithm: 'sha256', digits: 8, period: 45};

// The encoder is a test fixture only. No generated QR images in the source tree.
function raster(values, {scale = 5, invert = false, rotate = false} = {}) {
    const codes = values.map(value => encodeQR(value, 'raw', {scale, border: 4}));
    const width = codes.reduce((w, code) => w + code.length, 0);
    const height = Math.max(...codes.map(code => code.length));
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    let left = 0;
    for (const code of codes) {
        for (const [y, row] of code.entries()) {
            for (const [x, black] of row.entries()) {
                const pixel = rotate ? x * width + left + code.length - y - 1 : y * width + left + x;
                if (Boolean(black) !== invert) data.fill(0, pixel * 4, pixel * 4 + 3);
            }
        }
        left += code.length;
    }
    return {width, height, data};
}

for (const [name, opts] of Object.entries({ordinary: {}, rotated: {rotate: true}, inverted: {invert: true}, small: {scale: 3}})) {
    test('Read a single ' + name + ' QR and separate the key from the review profile', async () => {
        const result = await decodeTotpPixels(raster([link], opts));
        assert.deepEqual(result, {secret: key, profile});
        assert.ok(Object.isFrozen(result.profile));
    });
}
for (const [name, second] of Object.entries({duplicate: link, different: link.replace('alice', 'bob'),
    unrelated: 'https://example.invalid/'})) {
    test('Reject an image with a second QR, even when ' + name, async () => {
        assert.deepEqual(await decodeTotpPixels(raster([link, second])), {error: 'qr-multiple'});
    });
}
test('A blank image gives a generic error', async () => {
    const image = raster([link]);
    image.data.fill(255);
    assert.deepEqual(await decodeTotpPixels(image), {error: 'qr-unreadable'});
});

for (const [name, value] of Object.entries({
    URL: 'https://example.invalid/?secret=' + key,
    migration: 'otpauth-migration://offline?data=PRIVATE',
    HOTP: link.replace('totp', 'hotp'),
    'unknown field': link + '&image=https://example.invalid',
    'duplicate secret': link + '&secret=' + key,
    'conflicting issuer': link.replace('issuer=Example', 'issuer=Other'),
    'invalid key': link.replace(key, 'ABCD'),
    'unsupported digits': link.replace('digits=8', 'digits=7'),
})) {
    test('Reject QR payload without disclosing contents or parser details, ' + name, async () => {
        assert.deepEqual(await decodeTotpPixels(raster([value])), {error: 'qr-invalid'});
    });
}

for (const mode of [0, 1]) test('QR import requires consent and preserves the profile after readback, CSE ' + mode, async () => {
    const f = fixture({mode, challenge: !!mode});
    await f.ready();
    const before = f.calls.length;
    const form = {...synthetic(), ...await decodeTotpPixels(raster([link]))};
    const options = {verifySession: async () => true};
    await assert.rejects(f.session.createNewOtp(form, options), {code: 'create-invalid-import'});
    assert.equal(f.calls.length, before);
    const result = await f.session.createNewOtp({...form, importConfirmed: true}, options);
    assert.equal(f.writes().length, 1);
    const {data} = f.writes()[0];
    assert.doesNotMatch(JSON.stringify(data), /otpauth:|importConfirmed|image\/|profile/);
    const otp = parseOtpCustomFields(data.customFields.replace(/^enc:/, '')).otp;
    assert.deepEqual(otp, {...profile, secret: key, type: 'totp'});
    assert.ok(!JSON.stringify(result).includes(key));
    assert.equal((await f.session.totpFor(result.id, 59000)).code.length, 8);
    f.session.dispose();
});

// Incomplete headers are enough to verify rejection before bitmap allocation.
function png(width, height, chunk = 'IDAT') {
    const header = Buffer.alloc(45);
    header.write('89504e470d0a1a0a0000000d49484452', 'hex');
    header.writeUInt32BE(width, 16);
    header.writeUInt32BE(height, 20);
    header.write(chunk, 37);
    return header;
}
function webp(chunk, payload) {
    const header = Buffer.alloc(20 + payload.length + (payload.length & 1));
    header.write('RIFF');
    header.writeUInt32LE(header.length - 8, 4);
    header.write('WEBP' + chunk, 8);
    header.writeUInt32LE(payload.length, 16);
    payload.copy(header, 20);
    return header;
}
for (const [name, type, bytes, error] of [
    ['SVG', 'svg+xml', '<svg/>', 'qr-format'],
    ['disguised SVG', 'png', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'qr-format'],
    ['GIF', 'gif', 'GIF89a', 'qr-format'],
    ['mismatched MIME', 'jpeg', png(10, 10), 'qr-format'],
    ['empty', 'png', '', 'qr-format'],
    ['truncated', 'png', png(10, 10).subarray(0, 20), 'qr-unreadable'],
    ['animated PNG', 'png', png(10, 10, 'acTL'), 'qr-format'],
    ['animated WebP', 'webp', webp('VP8X', Buffer.from('02000000000000000000', 'hex')), 'qr-format'],
    ['zero width', 'png', png(0, 10), 'qr-size'],
    ['long side', 'png', png(8193, 1), 'qr-size'],
    ['pixel budget', 'png', png(4000, 4001), 'qr-size'],
    ['large JPEG', 'jpeg', Buffer.from('ffd8ffc20008082001200103', 'hex'), 'qr-size'],
    ['large WebP', 'webp', webp('VP8 ', Buffer.from('0000009d012a01200120', 'hex')), 'qr-size'],
    ['large lossless WebP', 'webp', webp('VP8L', Buffer.from('2f00200000', 'hex')), 'qr-size'],
]) {
    test('Block unsafe or unsupported images before decode, ' + name, async () => {
        const file = new Blob([bytes], {type: 'image/' + type});
        assert.deepEqual(await readQrImage(file, new AbortController().signal), {error});
    });
}

test('Check size before reading any bytes, suppress private file errors', async () => {
    const {signal} = new AbortController();
    let reads = 0;
    const file = {type: 'image/png', size: 8388609, arrayBuffer() { reads++; throw new Error('PRIVATE'); }};
    assert.deepEqual(await readQrImage(file, signal), {error: 'qr-size'});
    assert.equal(reads, 0);
    assert.deepEqual(await readQrImage({...file, size: 1}, signal), {error: 'qr-unreadable'});
    assert.equal(reads, 1);
});

test('Cancel a pending file read, erase late bytes and ignore subsequent reads', async () => {
    const task = new AbortController();
    const bytes = png(100, 100);
    let reads = 0;
    const file = {type: 'image/png', size: bytes.length, arrayBuffer() { reads++; return bytes.buffer; }};
    const pending = readQrImage(file, task.signal);
    task.abort();
    assert.equal(await pending, null);
    assert.ok(bytes.every(n => n === 0));
    assert.equal(await readQrImage(file, task.signal), null);
    assert.equal(reads, 1);
});
