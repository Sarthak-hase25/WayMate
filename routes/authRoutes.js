const express = require('express');
const auth = require('../controllers/authController');
const { isGuest, isAuthenticated } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');

module.exports = (redis, prefix) => {
    const router = express.Router();
    const verifyAccount = rateLimit(redis, prefix + 'mfa-account', 10, 300, req => req.session.mfaChallenge?.id || 'missing');
    router.get('/signup', isGuest, auth.showSignup);
    router.post('/signup', isGuest, rateLimit(redis, prefix + 'signup', 10, 900), auth.signup);
    router.get('/login', isGuest, auth.showLogin);
    router.post('/login', isGuest, rateLimit(redis, prefix + 'login-ip', 30, 900),
        rateLimit(redis, prefix + 'login-account', 12, 900, auth.emailBucket), auth.login);
    router.get('/login/verify', isGuest, auth.showMfa);
    router.post('/login/verify', isGuest, rateLimit(redis, prefix + 'mfa-ip', 25, 300), (req, res, next) => {
        if (!req.session.mfaChallenge || req.session.mfaChallenge.expires <= Date.now()) return res.redirect('/login');
        next();
    }, verifyAccount, auth.verifyMfa);
    router.post('/logout', auth.logout);
    router.get('/dashboard', isAuthenticated, auth.dashboard);
    return router;
};
