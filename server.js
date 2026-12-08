const { renderPage } = require('./dist/render.cjs');
const { once } = require('node:events');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const { createClient } = require('redis');

const { securityHeaders, csrf, rateLimit } = require('./middleware/security');

const envPath = path.join(__dirname, '.env');
require('dotenv').config({
    path: process.env.NODE_ENV === 'production' ? envPath : [path.join(__dirname, '.env.local'), envPath],
    quiet: true
});

class StartupError extends Error {}

async function createApp(redis, { origin, secret, production, redisPrefix = 'waymate:' }) {
    const { RedisStore } = await import('connect-redis');
    const app = express();
    const cookieName = production ? '__Host-waymate' : 'waymate';
    app.disable('x-powered-by');
    if (production) app.set('trust proxy', 1);
    app.locals.cookieName = cookieName;
    app.use(securityHeaders(production));
    if (production) app.use((req, res, next) => {
        if (req.path !== '/health' && req.get('host') !== new URL(origin).host) return res.sendStatus(421);
        next();
    });
    app.use((req, res, next) => {
        if (decodeURIComponent(req.path).toLowerCase().endsWith('.map')) return res.sendStatus(404);
        next();
    });
    app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'deny' }));
    app.get('/assets/cancellation.js', (req, res) => res.sendFile(path.join(__dirname, 'dist', 'cancellation.js')));
    app.get('/health', (req, res) => res.sendStatus(
        redis.isReady && mongoose.connection.readyState === 1 ? 200 : 503
    ));
    app.use(rateLimit(redis, redisPrefix + 'requests', 240, 60));
    app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 30 }));
    app.use(session({
        name: cookieName,
        secret,
        resave: false,
        saveUninitialized: false,
        store: new RedisStore({ client: redis, prefix: redisPrefix + 'session:' }),
        cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 86400000 }
    }));
    app.use(csrf(origin));
    app.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        res.locals.user = req.session.userId
            ? { id: req.session.userId, name: req.session.userName }
            : null;
        next();
    });
    app.get('/', (req, res) => renderPage(res, 'home', { title: 'Share a local ride' }));
    app.get('/privacy', (req, res) => renderPage(res, 'privacy', { title: 'Privacy Policy' }));
    app.get('/terms', (req, res) => renderPage(res, 'terms', { title: 'Terms and Conditions' }));
    app.use('/', require('./routes/authRoutes')(redis, redisPrefix));
    app.use('/rides', require('./routes/rideRoutes'));
    app.use('/profile', require('./routes/profileRoutes')(redis, redisPrefix));
    app.use((req, res) => renderPage(res.status(404), '404', { title: 'Page not found' }));
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        if (err instanceof URIError || err.status === 400) return res.sendStatus(400);
        if (err.status === 413) return res.sendStatus(413);
        console.error('WayMate request failed');
        res.status(503).send('Service temporarily unavailable. Please try again later.');
    });
    return app;
}

async function start() {
    const { APP_ORIGIN, MONGO_URI, REDIS_URL, SESSION_SECRET, MFA_ENCRYPTION_KEY, RENDER, RENDER_EXTERNAL_URL } = process.env;
    const production = process.env.NODE_ENV === 'production';
    const configuredOrigin = APP_ORIGIN || (production && RENDER === 'true' ? RENDER_EXTERNAL_URL : '');
    const origin = URL.parse(configuredOrigin || '');
    const validKey = (key) => /^[a-f0-9]{64}$/i.test(key || '') && !/^([a-f0-9])\1{63}$/i.test(key);
    if (!origin || origin.origin !== configuredOrigin || !['http:', 'https:'].includes(origin.protocol)) {
        const hint = production
            ? 'Set APP_ORIGIN to your public HTTPS origin.'
            : 'Set APP_ORIGIN to the site origin, for example http://localhost:3000.';
        throw new StartupError(hint + ' Use the origin without a path or trailing slash.');
    }
    if (production && origin.protocol !== 'https:') {
        throw new StartupError('Production must use an HTTPS origin.');
    }
    if (!MONGO_URI) throw new StartupError('Set MONGO_URI to the MongoDB connection URL.');
    if (!['redis:', 'rediss:'].includes(URL.parse(REDIS_URL || '')?.protocol)) {
        throw new StartupError('Set REDIS_URL to a Redis connection URL, for example redis://127.0.0.1:6379.');
    }
    if (!validKey(SESSION_SECRET) || !validKey(MFA_ENCRYPTION_KEY)
        || SESSION_SECRET.toLowerCase() === MFA_ENCRYPTION_KEY.toLowerCase()) {
        throw new StartupError('Set SESSION_SECRET and MFA_ENCRYPTION_KEY to separate random 64-character hex values.');
    }

    const redis = createClient({
        url: REDIS_URL,
        disableOfflineQueue: true,
        socket: { connectTimeout: 5000, reconnectStrategy: (retries) => retries < 8 ? 500 : false }
    });
    let ready = false;
    redis.on('error', () => {
        if (ready) console.error('Redis connection error');
    });
    await Promise.all([
        mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 8000 })
            .catch(() => { throw new StartupError('Could not connect to MongoDB. Check MONGO_URI and start the MongoDB service.'); }),
        redis.connect()
            .catch(() => { throw new StartupError('Could not connect to Redis. Check REDIS_URL and start the Redis service.'); })
    ]);
    await require('./models/User').init()
        .catch(() => { throw new StartupError('Could not initialize the MongoDB user collection and indexes.'); });
    const app = await createApp(redis, { origin: origin.origin, secret: SESSION_SECRET, production });
    const port = Number(process.env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new StartupError('Set PORT to a number between 1 and 65535.');
    }
    const listenHost = production ? undefined : 'localhost';
    const server = app.listen(port, listenHost);
    await once(server, 'listening').catch(error => {
        if (error.code === 'EADDRINUSE') throw new StartupError('PORT is already in use. Stop the other process or set a different PORT.');
        throw error;
    });
    ready = true;
    console.log(production ? 'WayMate is ready' : 'WayMate is ready at ' + origin.origin);
}

if (require.main === module) {
    start().catch(error => {
        const detail = error instanceof StartupError ? ' ' + error.message : '';
        console.error('WayMate could not start.' + detail);
        process.exit(1);
    });
}

module.exports = { createApp };
