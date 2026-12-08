export function Form({ action, csrfToken, className, children, onSubmit }) {
    return (
        <form action={action} method="post" className={className} onSubmit={onSubmit}>
            <input type="hidden" name="_csrf" value={csrfToken} />
            {children}
        </form>
    );
}

export function Field({ label, type = 'text', required = true, ...props }) {
    return <label>{label}<input type={type} required={required} {...props} /></label>;
}

export function Notice({ children, role = 'alert' }) {
    return children ? <p className="notice" role={role}>{children}</p> : null;
}

export function Layout({ title, csrfToken, signedIn, children, loadCancellation }) {
    return (
        <html lang="en">
            <head>
                <meta charSet="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>{title + ' | WayMate'}</title>
                <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
                <link rel="stylesheet" href="/css/waymate.css" />
                {loadCancellation && <script defer src="/assets/cancellation.js"></script>}
            </head>
            <body className="site">
                <a className="skip-link" href="#content">Skip to content</a>
                <header className="site-header">
                    <nav className="shell site-nav" aria-label="Main">
                        <a className="brand" href="/"><img src="/favicon.svg" width="30" height="30" alt="" />WayMate</a>
                        <div className="nav-links">
                            {signedIn ? (
                                <>
                                    <a href="/dashboard">Dashboard</a>
                                    <a href="/rides">Find rides</a>
                                    <a href="/rides/my-rides">My rides</a>
                                    <a href="/rides/my-bookings">My bookings</a>
                                    <a href="/profile">Account</a>
                                    <Form action="/logout" csrfToken={csrfToken}>
                                        <button type="submit" className="button quiet">Log out</button>
                                    </Form>
                                </>
                            ) : (
                                <>
                                    <a href="/login">Log in</a>
                                    <a href="/signup" className="button">Create account</a>
                                </>
                            )}
                        </div>
                    </nav>
                </header>
                <main id="content" className="shell content">{children}</main>
                <footer className="site-footer">
                    <div className="shell footer-links">
                        <span>WayMate</span>
                        <a href="/privacy">Privacy Policy</a>
                        <a href="/terms">Terms and Conditions</a>
                    </div>
                </footer>
            </body>
        </html>
    );
}
