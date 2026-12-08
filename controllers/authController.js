const { renderPage } = require('../dist/render.cjs');
const User = require('../models/User');
const Ride = require('../models/ride');
const { departureWindow } = require('./rideController');
const { validPassword, hashPassword, verifyPassword } = require('../middleware/password');
const { regenerate, signIn } = require('../middleware/auth');
const { unseal, codeStep, recoveryHash } = require('../middleware/mfa');

const render = (res, page, error = null) => renderPage(res, page, {
    title: { signup: 'Sign up', login: 'Log in', 'mfa-login': 'Two-step verification' }[page], error
});
const invalidLogin = (res) => render(res.status(401), 'login', 'Invalid email or password.');
const dummyHash = 'scrypt:' + '0'.repeat(32) + ':' + '0'.repeat(128);


function accountInput(body) {
    if (!['name', 'email', 'phone', 'college'].every(field => typeof body[field] === 'string')) return null;
    const { name, email, phone, college } = body;
    return { name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim(), college: college.trim() };
}

exports.accountInput = accountInput;
exports.emailBucket = (req) => typeof req.body?.email === 'string'
    ? req.body.email.slice(0, 254).trim().toLowerCase() : 'missing';
exports.showSignup = (req, res) => render(res, 'signup');
exports.showLogin = (req, res) => render(res, 'login');

exports.signup = async (req, res) => {
    const account = accountInput(req.body);
    const { password, confirmPassword } = req.body;
    if (!account || !validPassword(password) || password !== confirmPassword) {
        return render(res.status(400), 'signup', 'Check your account details and use a matching password of at least 15 characters.');
    }
    try {
        const user = await User.create({ ...account, password });
        await signIn(req, user);
        res.redirect('/dashboard');
    } catch (error) {
        if (error.code === 11000 || error.name === 'ValidationError') {
            return render(res.status(400), 'signup', 'Could not create an account with those details.');
        }
        throw error;
    }
};

exports.login = async (req, res) => {
    const { email, password } = req.body;
    if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string'
        || Buffer.byteLength(password) > 512) return invalidLogin(res);
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password +mfaSecret');
    if (!(await verifyPassword(password, user?.password || dummyHash)) || !user) return invalidLogin(res);
    if (user.password.startsWith('$2') && Buffer.byteLength(password) <= 72) {
        const previous = user.password;
        await User.updateOne({ _id: user.id, password: previous }, { $set: { password: await hashPassword(password) } });
    }
    if (user.mfaSecret) {
        await regenerate(req);
        req.session.mfaChallenge = { id: user.id, version: user.authVersion, expires: Date.now() + 5 * 60_000 };
        return res.redirect('/login/verify');
    }
    await signIn(req, user);
    res.redirect('/dashboard');
};

function challenge(req) {
    const pending = req.session.mfaChallenge;
    return pending && pending.expires > Date.now() ? pending : null;
}

exports.showMfa = (req, res) => {
    if (!challenge(req)) return res.redirect('/login');
    render(res, 'mfa-login');
};

exports.verifyMfa = async (req, res) => {
    const pending = challenge(req);
    if (!pending) return res.redirect('/login');
    const user = await User.findById(pending.id).select('+mfaSecret');
    if (!user?.mfaSecret || user.authVersion !== pending.version) return res.redirect('/login');
    const filter = { _id: user.id, mfaSecret: user.mfaSecret };
    if (user.authVersion === 0) filter.$or = [{ authVersion: 0 }, { authVersion: { $exists: false } }];
    else filter.authVersion = user.authVersion;
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    const step = codeStep(unseal(user.mfaSecret, user.id), code);
    let result;
    if (step !== null) {
        result = await User.updateOne({ ...filter, mfaLastStep: { $lt: step } }, { $set: { mfaLastStep: step } });
    } else if (/^[a-f0-9]{24}$/i.test(code)) {
        const digest = recoveryHash(code, user.id);
        result = await User.updateOne({ ...filter, mfaRecovery: digest }, { $pull: { mfaRecovery: digest } });
    }
    if (!result?.modifiedCount) return render(res.status(401), 'mfa-login', 'Enter a current code or an unused recovery code.');
    await signIn(req, user);
    res.redirect('/dashboard');
};

exports.logout = (req, res, next) => {
    req.session.destroy((error) => {
        if (error) return next(error);
        res.clearCookie(req.app.locals.cookieName, { secure: req.secure, httpOnly: true, sameSite: 'lax' });
        res.redirect('/');
    });
};

exports.dashboard = async (req, res) => {
    const owner = req.session.userId;
    const upcoming = { status: 'active', $or: departureWindow() };
    const [offeredRides, bookedRides] = await Promise.all([
        Ride.countDocuments({ driver: owner, ...upcoming }),
        Ride.countDocuments({ passengers: owner, ...upcoming })
    ]);
    renderPage(res, 'dashboard', { title: 'Dashboard', offeredRides, bookedRides });
};
