import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveOtpTab} from '../../src/ui/tab-lock.mjs';
import {deferred, settle} from './helpers.mjs';

const page = 'https://fixture.invalid/nc/index.php/apps/passwords_otp/';
const endpoint = '/nc/apps/passwords_otp/bootstrap';
function fixture(request, url = page, bootstrap = endpoint) {
    const life = new AbortController();
    let losses = 0;
    const decision = reserveOtpTab(bootstrap, url, life.signal, () => losses++, {locks: {request}});
    return {decision, leave: () => life.abort(), losses: () => losses};
}

test('Lock scope uses only the installation path, across clean URLs, query strings and front controllers', async () => {
    const names = [];
    const busy = async (name, options, callback) => {
        names.push(name);
        assert.deepEqual(options, {mode: 'exclusive', ifAvailable: true});
        return callback(null);
    };
    for (const [url, bootstrap] of [
        [page + '?x=private#secret', endpoint],
        [page.replace('/index.php', '').slice(0, -1), page + 'bootstrap'],
        [page.replace('/nc/', '/other/'), endpoint.replace('/nc/', '/other/')],
        [page.replace('/nc/', '/'), endpoint.replace('/nc/', '/')],
    ]) assert.equal(await fixture(busy, url, bootstrap).decision, 'busy');
    assert.deepEqual(names, ['passwords_otp:/nc/', 'passwords_otp:/nc/', 'passwords_otp:/other/', 'passwords_otp:/']);
});

test('Invalid bootstrap, missing Web Locks, policy denial and unexpected grants all fail closed', async () => {
    let calls = 0;
    for (const url of ['https://else.invalid' + endpoint, endpoint + '?id=private', '/nc/other/bootstrap']) {
        assert.equal(await fixture(() => { calls++; }, page, url).decision, 'unavailable');
    }
    assert.equal(calls, 0);
    for (const request of [undefined, () => { throw new Error('private'); },
        async () => { throw new Error('private'); }, async (name, options, grant) => grant({name, mode: 'shared'}),
        async (name, options, grant) => grant({name: 'other', mode: 'exclusive'})]) {
        assert.equal(await fixture(request).decision, 'unavailable');
    }
});

test('A grant stays held until document exit and normal release never reports lost ownership', async () => {
    let released = false;
    const f = fixture(async (name, {mode}, grant) => {
        await grant({name, mode});
        released = true;
    });
    assert.equal(await f.decision, 'held');
    await settle();
    assert.equal(released, false);
    f.leave();
    await settle();
    assert.equal(released, true);
    assert.equal(f.losses(), 0);
});

test('Late grant after exit cannot retain ownership or start the app', async () => {
    const gate = deferred();
    const f = fixture(async (name, {mode}, grant) => {
        await gate.promise;
        return grant({name, mode});
    });
    f.leave();
    gate.resolve();
    assert.equal(await f.decision, 'unavailable');
    assert.equal(f.losses(), 0);
});

test('An unexpected end of the browser lock request revokes the owner', async () => {
    const lost = deferred();
    const f = fixture((name, {mode}, grant) => {
        grant({name, mode});
        return lost.promise;
    });
    assert.equal(await f.decision, 'held');
    lost.reject(new Error('private'));
    await settle();
    assert.equal(f.losses(), 1);
    f.leave();
});
