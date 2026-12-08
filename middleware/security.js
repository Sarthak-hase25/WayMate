const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { isIP } = require('node:net');

function securityHeaders(production) {
    return (req, res, next) => {

        res.set({
            'Content-Security-Policy': [
                "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'",
                "form-action 'self'", "script-src 'self'",
                "style-src 'self'", "img-src 'self' data:", "connect-src 'self'",
                ...(production ? ['upgrade-insecure-requests'] : [])
            ].join('; '),
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'same-origin',
            'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
        });
        if (production) res.set('Strict-Transport-Security', 'max-age=31536000');
        next();
    };
}

function csrf(origin) {
    return (req, res, next) => {
        res.locals.csrfToken = '';
        if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            if (req.method === 'GET') {
                req.session.csrfToken ||= randomBytes(32).toString('hex');
                res.locals.csrfToken = req.session.csrfToken;
            }
            return next();
        }
        if (req.get('origin') && req.get('origin') !== origin) return res.sendStatus(403);
        if (!req.is('application/x-www-form-urlencoded')) return res.sendStatus(415);
        const supplied = req.body?._csrf;
        const expected = req.session.csrfToken;
        if (typeof supplied !== 'string' || !/^[a-f0-9]{64}$/.test(supplied)
            || !expected || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
            return res.sendStatus(403);
        }
        res.locals.csrfToken = expected;
        next();
    };
}

const increment = [
    "local count = redis.call('INCR', KEYS[1])",
    "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
    "return {count, redis.call('TTL', KEYS[1])}"
].join('\n');

function clientBucket(req) {
    const ip = req.ip || 'unknown';
    if (isIP(ip) !== 6) return ip;
    if (ip.toLowerCase().startsWith('::ffff:') && isIP(ip.slice(7)) === 4) return ip.slice(7);
    const canonical = new URL('http://[' + ip + ']').hostname.slice(1, -1);
    const [left, right] = canonical.split('::');
    const leading = left ? left.split(':') : [];
    const trailing = right ? right.split(':') : [];
    return [...leading, ...Array(8 - leading.length - trailing.length).fill('0'), ...trailing]
        .slice(0, 4).join(':');
}

function rateLimit(redis, scope, max, seconds, identify = clientBucket) {
    return async (req, res, next) => {
        const identity = createHash('sha256').update(identify(req)).digest('hex');
        const [count, ttl] = await redis.eval(increment, {
            keys: ['limit:' + scope + ':' + identity], arguments: [String(seconds)]
        });
        if (count > max) return res.set('Retry-After', String(Math.max(1, ttl))).sendStatus(429);
        next();
    };
}

module.exports = { securityHeaders, csrf, rateLimit };
