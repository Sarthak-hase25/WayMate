const { renderPage } = require('../dist/render.cjs');
const User = require('../models/User');
const { accountInput } = require('./authController');
const { validPassword, hashPassword } = require('../middleware/password');
const { signIn } = require('../middleware/auth');
const { newSecret, seal, unseal, codeStep, recoveryHash, recoveryCodes } = require('../middleware/mfa');

function render(res, user, { error = null, success = null } = {}) {
    const { name, email, phone, college, mfaSecret } = user;
    renderPage(res, 'profile', {
        title: 'My profile', account: { name, email, phone, college, mfaEnabled: Boolean(mfaSecret) }, error, success
    });
}

async function profile(req, fields = '') {
    return User.findById(req.session.userId).select(fields + ' +mfaSecret');
}

exports.showProfile = async (req, res) => {
    const user = await profile(req);
    if (!user) return res.redirect('/login');
    render(res, user, { success: req.query.updated === '1' ? 'Profile updated.' : null });
};

exports.updateProfile = async (req, res) => {
    const user = await profile(req);
    if (!user) return res.redirect('/login');
    const account = accountInput(req.body);
    if (!account) return render(res.status(400), user, { error: 'Check your profile details.' });
    try {
        user.set(account);
        await user.save();
    } catch (error) {
        if (error.code === 11000 || error.name === 'ValidationError') {
            return render(res.status(400), user, { error: 'Check your profile details and use an available email address.' });
        }
        throw error;
    }
    req.session.userName = user.name;
    res.redirect('/profile?updated=1');
};

function versionFilter(user) {
    return user.authVersion === 0
        ? { $or: [{ authVersion: 0 }, { authVersion: { $exists: false } }] }
        : { authVersion: user.authVersion };
}

exports.changePassword = async (req, res) => {
    const user = await profile(req, '+password');
    if (!user) return res.redirect('/login');
    const { currentPassword, newPassword, confirmPassword } = req.body;
    if (!validPassword(newPassword) || newPassword !== confirmPassword
        || !(await user.comparePassword(currentPassword))) {
        return render(res.status(400), user, { error: 'Check your current password and use a matching new password of at least 15 characters.' });
    }
    const updated = await User.findOneAndUpdate(
        { _id: user.id, ...versionFilter(user) },
        { $set: { password: await hashPassword(newPassword) }, $inc: { authVersion: 1 } },
        { returnDocument: 'after' }
    );
    if (!updated) return res.redirect('/login');
    await signIn(req, updated);
    res.redirect('/profile');
};

exports.startMfa = async (req, res) => {
    const user = await profile(req, '+password');
    if (!user) return res.redirect('/login');
    if (user.mfaSecret) return res.redirect('/profile');
    if (!(await user.comparePassword(req.body.password))) {
        return render(res.status(401), user, { error: 'Enter your current password to set up two-step verification.' });
    }
    req.session.mfaEnrollment = {
        secret: seal(newSecret(), user.id), version: user.authVersion, expires: Date.now() + 10 * 60_000
    };
    res.redirect('/profile/mfa/setup');
};

function enrollment(req) {
    const pending = req.session.mfaEnrollment;
    return pending && pending.expires > Date.now() && pending.version === req.session.authVersion ? pending : null;
}

function renderMfa(res, secret, error = null) {
    renderPage(res, 'mfa-setup', { title: 'Set up two-step verification', secret, error });
}

exports.showMfa = (req, res) => {
    const pending = enrollment(req);
    if (!pending) return res.redirect('/profile');
    renderMfa(res, unseal(pending.secret, req.session.userId));
};

exports.enableMfa = async (req, res) => {
    const pending = enrollment(req);
    if (!pending) return res.redirect('/profile');
    const user = await profile(req);
    if (!user || user.mfaSecret) return res.redirect('/profile');
    const secret = unseal(pending.secret, user.id);
    const step = codeStep(secret, req.body.code);
    if (step === null) return renderMfa(res.status(400), secret, 'Enter the current code from your authenticator app.');
    const codes = recoveryCodes();
    const updated = await User.findOneAndUpdate(
        { _id: user.id, mfaSecret: { $exists: false }, ...versionFilter(user) },
        {
            $set: {
                mfaSecret: pending.secret,
                mfaLastStep: step,
                mfaRecovery: codes.map(code => recoveryHash(code, user.id))
            },
            $inc: { authVersion: 1 }
        },
        { returnDocument: 'after' }
    );
    if (!updated) return res.redirect('/profile');
    await signIn(req, updated);
    res.locals.csrfToken = req.session.csrfToken = require('node:crypto').randomBytes(32).toString('hex');
    renderPage(res, 'mfa-recovery', { title: 'Save your recovery codes', codes });
};
