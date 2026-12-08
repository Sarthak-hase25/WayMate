const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const bcrypt = require('bcryptjs');
const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function validPassword(value) {
    return typeof value === 'string' && [...value].length >= 15 && Buffer.byteLength(value) <= 512;
}

async function hashPassword(value) {
    const salt = randomBytes(16);
    const key = await derive(value, salt, 64, options);
    return 'scrypt:' + salt.toString('hex') + ':' + key.toString('hex');
}

async function verifyPassword(value, hash) {
    if (typeof value !== 'string' || Buffer.byteLength(value) > 512) return false;
    if (/^\$2[aby]\$/.test(hash)) return bcrypt.compare(value, hash);
    const match = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(hash);
    if (!match) return false;
    const actual = await derive(value, Buffer.from(match[1], 'hex'), 64, options);
    return timingSafeEqual(actual, Buffer.from(match[2], 'hex'));
}

module.exports = { validPassword, hashPassword, verifyPassword };
