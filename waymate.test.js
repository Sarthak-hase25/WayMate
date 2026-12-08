const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const mongoose = require('mongoose');
const { createClient } = require('redis');
const { TOTP } = require('otpauth');
const { createApp } = require('./server');
const { hashPassword, verifyPassword } = require('./middleware/password');
const { newSecret, seal, unseal, codeStep } = require('./middleware/mfa');

process.env.MFA_ENCRYPTION_KEY = randomBytes(32).toString('hex');

function redisDouble() {
    const data = new Map();
    return {
        eval: async (script, { keys: [key], arguments: [seconds] }) => {
            const count = (data.get(key) || 0) + 1;
            data.set(key, count);
            return [count, Number(seconds)];
        },
        get: async key => data.get(key),
        set: async (key, value) => data.set(key, value),
        expire: async () => true,
        del: async keys => keys.forEach(key => data.delete(key))
    };
}

async function site(t, redis = redisDouble()) {
    const redisPrefix = 'waymate-test:' + randomBytes(8).toString('hex') + ':';
    const origin = 'http://localhost:3000';
    const app = await createApp(redis, { origin, secret: randomBytes(32).toString('hex'), production: false, redisPrefix });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
    function client() {
        let cookie;
        const request = async (path, options = {}) => {
            const headers = new Headers(options.headers);
            if (cookie) headers.set('cookie', cookie);
            const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
                ...options, headers, redirect: 'manual'
            });
            const setCookie = response.headers.get('set-cookie');
            if (setCookie) cookie = setCookie.split(';')[0];
            return response;
        };
        const form = async (path) => {
            const response = await request(path);
            assert.equal(response.status, 200, path);
            const html = await response.text();
            const token = /name="_csrf" value="([a-f0-9]{64})"/.exec(html)?.[1];
            assert.ok(token, path);
            return { response, html, token };
        };
        const post = (path, token, data = {}, requestOrigin = origin) => request(path, {
            method: 'POST', headers: { origin: requestOrigin }, body: new URLSearchParams({ _csrf: token, ...data })
        });
        return { request, form, post };
    }
    return { client, redisPrefix };
}

test('public pages, same-origin forms, CSP, source maps, and request limits', async (t) => {
    const { client } = await site(t);
    const browser = client();
    const { response, html, token } = await browser.form('/login');
    assert.match(response.headers.get('set-cookie'), /HttpOnly.*SameSite=Lax/i);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
    assert.match(html, /href="\/favicon.svg"/);
    for (const path of ['/', '/signup', '/privacy', '/terms', '/favicon.svg', '/css/waymate.css']) {
        assert.equal((await browser.request(path)).status, 200, path);
    }
    const cancellationScript = await browser.request('/assets/cancellation.js');
    assert.equal(cancellationScript.status, 200);
    assert.match(cancellationScript.headers.get('content-type'), /javascript/);
    assert.doesNotMatch(await cancellationScript.text(), /sourceMappingURL/);
    assert.equal((await browser.request('/assets/cancellation.js.map')).status, 404);
    assert.equal((await browser.request('/dist/render.cjs')).status, 404);
    assert.equal((await browser.request('/logout')).status, 404);
    assert.equal((await browser.request('/rides')).headers.get('location'), '/login');
    assert.equal((await browser.post('/login', '')).status, 403);
    assert.equal((await browser.post('/login', token, {}, 'https://other.example')).status, 403);
    const upload = new FormData();
    upload.set('file', new Blob(['test'], { type: 'text/plain' }), 'test.txt');
    assert.equal((await browser.request('/profile/update', { method: 'POST', body: upload })).status, 415);
    const account = { email: 'test@example.test' };
    for (let attempt = 0; attempt < 12; attempt++) {
        assert.equal((await browser.post('/login', token, account)).status, 401);
    }
    const limited = await browser.post('/login', token, account);
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '900');
});

test('password hashes and authenticator secrets verify and are separated by account', async () => {
    const password = 'long example password with spaces';
    const hash = await hashPassword(password);
    assert.notEqual(hash, await hashPassword(password));
    assert.equal(await verifyPassword(password, hash), true);
    assert.equal(await verifyPassword('different password', hash), false);
    const secret = newSecret();
    const encrypted = seal(secret, 'account');
    assert.equal(unseal(encrypted, 'account'), secret);
    assert.throws(() => unseal(encrypted, 'different-account'));
    const timestamp = Date.now();
    const code = new TOTP({ secret }).generate({ timestamp });
    assert.equal(codeStep(secret, code, timestamp), Math.floor(timestamp / 30000));
});

test('database flows enforce ride permissions, seat capacity, and MFA recovery', {
    skip: !process.env.TEST_MONGO_URI && 'Set TEST_MONGO_URI to run database-backed flows'
}, async (t) => {
    const dbName = 'waymate_test_' + randomBytes(8).toString('hex');
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName, serverSelectionTimeoutMS: 5000 });
    t.after(async () => {
        try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
    });
    const User = require('./models/User');
    await User.init();
    const redis = process.env.TEST_REDIS_URL ? createClient({ url: process.env.TEST_REDIS_URL }) : redisDouble();
    if (process.env.TEST_REDIS_URL) {
        redis.on('error', () => {});
        await redis.connect();
        t.after(() => redis.destroy());
    } else {
        t.diagnostic('Using a Redis test double for the database-backed flows.');
    }
    const { client, redisPrefix } = await site(t, redis);
    if (process.env.TEST_REDIS_URL) {
        // Leave the temporary keys to expire if the test exits unexpectedly.
        t.diagnostic('Redis test keys use the temporary prefix ' + redisPrefix);
    }
    const password = 'a long WayMate test password';
    async function register(name, phone) {
        const browser = client();
        const { token } = await browser.form('/signup');
        const email = name.toLowerCase() + '@example.test';
        const response = await browser.post('/signup', token, {
            name, email, phone, college: 'Test University', password, confirmPassword: password
        });
        assert.equal(response.headers.get('location'), '/dashboard');
        assert.equal((await browser.form('/dashboard')).response.status, 200);
        return { browser, email };
    }
    const driver = await register('Driver', '9000000001');
    const first = await register('First', '9000000002');
    const second = await register('Second', '9000000003');
    const { token: createToken } = await driver.browser.form('/rides/create');
    const create = await driver.browser.post('/rides/create', createToken, {
        from: 'Main Campus', to: 'Station', date: '2099-05-01', time: '14:00',
        seats: '1', price: '50', vehicleType: 'Car', vehicleNumber: 'TEST 123', notes: 'Meet by the <north gate>'
    });
    assert.equal(create.headers.get('location'), '/rides');
    const list = await first.browser.form('/rides?from=Campus');
    const ridePath = /href="(\/rides\/[a-f0-9]{24})"/.exec(list.html)?.[1];
    assert.ok(ridePath);
    const firstDetails = await first.browser.form(ridePath);
    const secondDetails = await second.browser.form(ridePath);
    assert.doesNotMatch(firstDetails.html, /9000000001|TEST 123/);
    assert.match(firstDetails.html, /&lt;north gate&gt;/);
    assert.equal((await first.browser.post(ridePath + '/cancel', firstDetails.token)).status, 404);
    const attempts = await Promise.all([
        first.browser.post(ridePath + '/book', firstDetails.token),
        second.browser.post(ridePath + '/book', secondDetails.token)
    ]);
    assert.deepEqual(attempts.map(response => response.status).sort(), [302, 409]);
    const winner = attempts[0].status === 302 ? first : second;
    assert.match((await winner.browser.form(ridePath)).html, /9000000001/);
    const owner = await driver.browser.form('/rides/my-rides');
    assert.match(owner.html, /src="\/assets\/cancellation.js"/);
    assert.match(owner.html, /data-cancellation="ride"/);
    assert.equal((await driver.browser.post(ridePath + '/cancel', owner.token)).headers.get('location'), '/rides/my-rides');
    assert.match((await winner.browser.form('/rides/my-bookings')).html, /Cancelled by driver/);

    const profile = await driver.browser.form('/profile');
    assert.equal((await driver.browser.post('/profile/mfa/start', profile.token, { password })).headers.get('location'), '/profile/mfa/setup');
    const setup = await driver.browser.form('/profile/mfa/setup');
    const secret = /<code class="recovery-code">([A-Z2-7]+)<\/code>/.exec(setup.html)?.[1];
    assert.ok(secret);
    const totp = new TOTP({ secret });
    const enrollmentCode = totp.generate({ timestamp: Date.now() - 30000 });
    const recovery = await driver.browser.post('/profile/mfa/enable', setup.token, { code: enrollmentCode });
    assert.equal(recovery.status, 200);
    const recoveryCode = /<code class="recovery-code">([a-f0-9]{24})<\/code>/.exec(await recovery.text())?.[1];
    assert.ok(recoveryCode);

    async function challenge() {
        const browser = client();
        const login = await browser.form('/login');
        const response = await browser.post('/login', login.token, { email: driver.email, password });
        assert.equal(response.headers.get('location'), '/login/verify');
        assert.equal((await browser.request('/dashboard')).headers.get('location'), '/login');
        const verify = await browser.form('/login/verify');
        return { browser, token: verify.token };
    }
    const mfa = await challenge();
    const currentCode = totp.generate();
    assert.equal((await mfa.browser.post('/login/verify', mfa.token, { code: currentCode })).headers.get('location'), '/dashboard');
    const fallback = await challenge();
    assert.equal((await fallback.browser.post('/login/verify', fallback.token, { code: currentCode })).status, 401);
    assert.equal((await fallback.browser.post('/login/verify', fallback.token, { code: recoveryCode })).headers.get('location'), '/dashboard');
    const used = await challenge();
    assert.equal((await used.browser.post('/login/verify', used.token, { code: recoveryCode })).status, 401);
});
