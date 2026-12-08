const { createCipheriv, createDecipheriv, createHmac, randomBytes } = require('node:crypto');
const { Secret, TOTP } = require('otpauth');

const key = () => Buffer.from(process.env.MFA_ENCRYPTION_KEY, 'hex');
const authenticator = (secret) => new TOTP({ issuer: 'WayMate', secret, period: 30, digits: 6 });

function newSecret() {
    return new Secret({ size: 20 }).base32;
}

function seal(secret, userId) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    cipher.setAAD(Buffer.from(userId));
    const ciphertext = Buffer.concat([cipher.update(secret, 'ascii'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url');
}

function unseal(value, userId) {
    const data = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12));
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('ascii');
}

function codeStep(secret, code, timestamp = Date.now()) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
    const delta = authenticator(secret).validate({ token: code, window: 1, timestamp });
    return delta === null ? null : Math.floor(timestamp / 30000) + delta;
}

function recoveryHash(code, userId) {
    return createHmac('sha256', key()).update('recovery:' + userId + ':' + code.toLowerCase()).digest('hex');
}

function recoveryCodes() {
    return Array.from({ length: 8 }, () => randomBytes(12).toString('hex'));
}

module.exports = { newSecret, seal, unseal, codeStep, recoveryHash, recoveryCodes };
