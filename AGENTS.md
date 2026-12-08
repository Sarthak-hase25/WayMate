# WayMate project requirements

- Use direct, specific interface copy and rectangular buttons with restrained corners. Avoid purple gradients, emoji icons, em dashes, cursor effects, heavy scroll animation, synthetic stock-style photos, invented reviews, and fabricated usage or financial metrics.
- Keep the favicon and the Privacy Policy and Terms and Conditions links working. Keep builder attribution out of the site. Use the existing Render service and verify its public HTTPS origin and legal pages before a release.
- Keep credentials and session data server side. Validate input at the request boundary, escape rendered data, scope ride and booking operations to the current account, and require CSRF protection for changes.
- Keep Redis-backed protections and the dependency lockfile in place. Keep personal data and secrets out of logs and public assets.
