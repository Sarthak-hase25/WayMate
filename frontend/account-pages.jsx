import { Field, Form, Notice } from './layout';

function AccountFields({ account = {} }) {
    return (
        <>
            <Field label="Name" name="name" autoComplete="name" maxLength={100} defaultValue={account.name} />
            <Field label="Email" type="email" name="email" autoComplete="email" maxLength={254} defaultValue={account.email} />
            <Field label="Phone number" type="tel" name="phone" autoComplete="tel-national"
                pattern="[0-9]{10}" maxLength={10} defaultValue={account.phone} />
            <Field label="College or organization" name="college" autoComplete="organization"
                maxLength={150} defaultValue={account.college} />
        </>
    );
}

export function Login({ csrfToken, error }) {
    return (
        <section className="panel narrow">
            <h1>Log in</h1>
            <Notice>{error}</Notice>
            <Form action="/login" csrfToken={csrfToken} className="stack">
                <Field label="Email" type="email" name="email" autoComplete="username" maxLength={254} />
                <Field label="Password" type="password" name="password" autoComplete="current-password" />
                <button type="submit" className="button">Log in</button>
            </Form>
            <p>New to WayMate? <a href="/signup">Create an account</a>.</p>
        </section>
    );
}

export function Signup({ csrfToken, error }) {
    return (
        <section className="panel narrow">
            <h1>Create an account</h1>
            <Notice>{error}</Notice>
            <Form action="/signup" csrfToken={csrfToken} className="stack">
                <AccountFields />
                <Field label="Password" type="password" name="password" autoComplete="new-password"
                    minLength={15} aria-describedby="password-hint" />
                <p id="password-hint" className="muted">Use at least 15 characters.</p>
                <Field label="Confirm password" type="password" name="confirmPassword" autoComplete="new-password" minLength={15} />
                <p>Read the <a href="/terms">Terms and Conditions</a> and <a href="/privacy">Privacy Policy</a>.</p>
                <button type="submit" className="button">Create account</button>
            </Form>
        </section>
    );
}

export function Profile({ csrfToken, account, error, success }) {
    return (
        <>
            <h1>Account</h1>
            <Notice>{error}</Notice>
            <Notice role="status">{success}</Notice>
            <div className="split card-list">
                <section className="panel">
                    <h2>Profile</h2>
                    <Form action="/profile/update" csrfToken={csrfToken} className="stack">
                        <AccountFields account={account} />
                        <button type="submit" className="button">Save profile</button>
                    </Form>
                </section>
                <section className="panel">
                    <h2>Change password</h2>
                    <Form action="/profile/change-password" csrfToken={csrfToken} className="stack">
                        <Field label="Current password" type="password" name="currentPassword" autoComplete="current-password" />
                        <Field label="New password" type="password" name="newPassword" autoComplete="new-password" minLength={15} />
                        <Field label="Confirm new password" type="password" name="confirmPassword" autoComplete="new-password" minLength={15} />
                        <button type="submit" className="button">Change password</button>
                    </Form>
                </section>
                <section className="panel">
                    <h2>Two-step verification</h2>
                    {account.mfaEnabled ? <p>Two-step verification is enabled.</p> : (
                        <>
                            <p>Use an authenticator app to add a second check when you sign in.</p>
                            <Form action="/profile/mfa/start" csrfToken={csrfToken} className="stack">
                                <Field label="Current password" type="password" name="password" autoComplete="current-password" />
                                <button type="submit" className="button">Set up verification</button>
                            </Form>
                        </>
                    )}
                </section>
            </div>
        </>
    );
}

export function MfaLogin({ csrfToken, error }) {
    return (
        <section className="panel narrow">
            <h1>Two-step verification</h1>
            <p>Enter the current code from your authenticator app or one of your recovery codes.</p>
            <Notice>{error}</Notice>
            <Form action="/login/verify" csrfToken={csrfToken} className="stack">
                <Field label="Verification code" name="code" autoComplete="one-time-code" maxLength={24} spellCheck={false} />
                <button type="submit" className="button">Verify and log in</button>
            </Form>
        </section>
    );
}

export function MfaSetup({ csrfToken, secret, error }) {
    return (
        <section className="panel narrow">
            <h1>Set up two-step verification</h1>
            <p>In your authenticator app, add a time-based account named WayMate and enter this setup key.</p>
            <p><code className="recovery-code">{secret}</code></p>
            <Notice>{error}</Notice>
            <Form action="/profile/mfa/enable" csrfToken={csrfToken} className="stack">
                <Field label="Code from your app" name="code" inputMode="numeric" autoComplete="one-time-code"
                    maxLength={6} pattern="[0-9]{6}" />
                <button type="submit" className="button">Enable verification</button>
            </Form>
        </section>
    );
}

export function MfaRecovery({ codes }) {
    return (
        <section className="panel narrow">
            <h1>Save your recovery codes</h1>
            <p>Store these somewhere secure. Each code can be used once if you lose access to your authenticator app. This is the only time WayMate shows them.</p>
            <ul className="recovery-list">
                {codes.map(code => <li key={code}><code className="recovery-code">{code}</code></li>)}
            </ul>
            <a className="button" href="/profile">Back to account</a>
        </section>
    );
}
