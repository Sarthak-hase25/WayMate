const express = require('express');
const profile = require('../controllers/profileController');
const { isAuthenticated } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');

module.exports = (redis, prefix) => {
    const router = express.Router();
    const sensitive = rateLimit(redis, prefix + 'profile-auth', 12, 900, req => req.session.userId);
    router.use(isAuthenticated);
    router.get('/', profile.showProfile);
    router.post('/update', profile.updateProfile);
    router.post('/change-password', sensitive, profile.changePassword);
    router.post('/mfa/start', sensitive, profile.startMfa);
    router.get('/mfa/setup', profile.showMfa);
    router.post('/mfa/enable', sensitive, profile.enableMfa);
    return router;
};
