import {decodeQRBatch} from 'qr/decode.js';
import {parseTotpLink} from './otpauth.mjs';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 16_000_000;
const MAX_SIDE = 8192;
const SCAN_SIDE = 2048;
const tag = (view, offset) => String.fromCharCode(...new Uint8Array(view.buffer, offset, 4));

// Inspect the real raster dimensions before asking the browser to allocate a
// bitmap. Bound metadata walks too. Never offer an SVG or URL to an image loader.
function pngSize(view) {
    if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a
            || view.getUint32(8) !== 13 || tag(view, 12) !== 'IHDR') return;
    let pos = 33;
    for (let i = 0; i < 256; i++) {
        const chunk = tag(view, pos + 4);
        pos += 12 + view.getUint32(pos);
        if (pos > view.byteLength || chunk === 'acTL' || chunk === 'IHDR') return;
        if (chunk === 'IDAT') return [view.getUint32(16), view.getUint32(20)];
    }
}

function jpegSize(view) {
    if (view.getUint16(0) !== 0xffd8) return;
    let pos = 2;
    for (let i = 0; i < 256; i++) {
        if (view.getUint8(pos++) !== 0xff) return;
        const marker = view.getUint8(pos++);
        const length = view.getUint16(pos);
        if (length < 2 || pos + length > view.byteLength) return;
        if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
            return [view.getUint16(pos + 5), view.getUint16(pos + 3)];
        }
        if (marker === 0xda || marker === 0xd9) return;
        pos += length;
    }
}

function webpSize(view) {
    if (tag(view, 0) !== 'RIFF' || tag(view, 8) !== 'WEBP'
            || view.getUint32(4, true) + 8 !== view.byteLength) return;
    let pos = 12, canvas;
    for (let i = 0; i < 256; i++) {
        const chunk = tag(view, pos), length = view.getUint32(pos + 4, true);
        pos += 8;
        if (pos + length > view.byteLength || chunk === 'ANIM' || chunk === 'ANMF') return;
        let size;
        if (chunk === 'VP8X') {
            if (i || length !== 10 || (view.getUint8(pos) & 2)) return;
            canvas = [(view.getUint32(pos + 4, true) & 0xffffff) + 1, (view.getUint32(pos + 6, true) >>> 8) + 1];
        } else if (chunk === 'VP8L' && length >= 5 && view.getUint8(pos) === 0x2f) {
            const bits = view.getUint32(pos + 1, true);
            size = [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
        } else if (chunk === 'VP8 ' && length >= 10 && (view.getUint32(pos + 2) & 0xffffff) === 0x9d012a) {
            size = [view.getUint16(pos + 6, true) & 0x3fff, view.getUint16(pos + 8, true) & 0x3fff];
        }
        if (size) {
            if (canvas && (canvas[0] !== size[0] || canvas[1] !== size[1])) return;
            return size;
        }
        pos += length + (length & 1);
    }
}

const formats = new Map([['image/png', pngSize], ['image/jpeg', jpegSize], ['image/webp', webpSize]]);
function allowed(width, height) {
    return width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE && width * height <= MAX_PIXELS;
}

function raster(bitmap) {
    const scale = Math.min(1, SCAN_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    try {
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
    } finally {
        canvas.width = canvas.height = 0;
    }
}

export async function decodeTotpPixels(image) {
    // Batch decoding finds additional symbols, including duplicates and URLs.
    // A terminal Error is the decoder's end-of-search marker, never UI text.
    const [results] = await decodeQRBatch([image], {
        maxSize: {width: image.width, height: image.height}, effort: 4, timeLimit: 80,
    });
    const codes = results.filter(value => typeof value === 'string');
    if (!codes.length) return {error: 'qr-unreadable'};
    if (codes.length !== 1) return {error: 'qr-multiple'};
    return parseTotpLink(codes[0]) ?? {error: 'qr-invalid'};
}

/** No file name, image, raw link, exception or decoder output enters the UI.
 * Cancellation invalidates results even when a browser operation cannot stop. */
export async function readQrImage(file, signal) {
    if (signal.aborted) return null;
    if (!file?.size || !formats.has(file.type)) return {error: 'qr-format'};
    if (file.size > MAX_BYTES) return {error: 'qr-size'};
    let bitmap, pixels;
    try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        try {
            if (signal.aborted) return null;
            const size = formats.get(file.type)(new DataView(bytes.buffer));
            if (!size) return {error: 'qr-format'};
            if (!allowed(...size)) return {error: 'qr-size'};
            bitmap = await createImageBitmap(new Blob([bytes], {type: file.type}));
        } finally {
            bytes.fill(0);
        }
        if (signal.aborted) return null;
        if (!allowed(bitmap.width, bitmap.height)) return {error: 'qr-size'};
        pixels = raster(bitmap);
        bitmap.close();
        bitmap = null;
        const result = await decodeTotpPixels(pixels);
        return signal.aborted ? null : result;
    } catch {
        return signal.aborted ? null : {error: 'qr-unreadable'};
    } finally {
        bitmap?.close();
        pixels?.data.fill(0);
    }
}
