const mongoose = require('mongoose');
const { hashPassword, verifyPassword } = require('../middleware/password');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254, match: /^\S+@\S+\.\S+$/ },
    phone: { type: String, required: true, match: /^[0-9]{10}$/ },
    college: { type: String, required: true, trim: true, maxlength: 150 },
    password: { type: String, required: true, select: false },
    authVersion: { type: Number, default: 0 },
    mfaSecret: { type: String, select: false },
    mfaLastStep: { type: Number, select: false },
    mfaRecovery: { type: [String], select: false },
    createdAt: { type: Date, default: Date.now }
}, { optimisticConcurrency: true });

userSchema.pre('save', async function () {
    if (this.isModified('password')) this.password = await hashPassword(this.password);
});

userSchema.methods.comparePassword = function (candidate) {
    return verifyPassword(candidate, this.password);
};

module.exports = mongoose.model('User', userSchema);
