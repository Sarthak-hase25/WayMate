const User = require('../models/User');

async function isAuthenticated(req, res, next) {
    if (!req.session.userId) return res.redirect('/login');
    const user = await User.findById(req.session.userId).select('authVersion');
    if (!user || user.authVersion !== req.session.authVersion) {
        return req.session.destroy((error) => error ? next(error) : res.redirect('/login'));
    }
    next();
}

function isGuest(req, res, next) {
    if (req.session.userId) return res.redirect('/dashboard');
    next();
}

function regenerate(req) {
    return new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
}

async function signIn(req, user) {
    await regenerate(req);
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.authVersion = user.authVersion;
}

module.exports = { isAuthenticated, isGuest, regenerate, signIn };
