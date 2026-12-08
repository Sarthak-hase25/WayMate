# WayMate

WayMate lets members of a campus or local community offer rides, find a departure, and book a seat. Drivers and passengers can manage their rides from separate account views.

## Features

- Search upcoming rides by pickup, destination, and date. Results are paginated and use India Standard Time.
- Post rides with a seat limit, a per-seat price, and vehicle details.
- Book seats with an atomic MongoDB update so concurrent requests cannot overbook a ride.
- Cancel a ride as its driver or cancel a booking as its passenger. Booked passengers can see a driver’s cancellation in their account.
- Reveal booking contact information only to the participants who need it.
- Enable authenticator-app two-step verification and save single-use recovery codes.

## Stack

Express renders React components on the server and serves local CSS. React adds confirmation to cancellation forms in the browser. Forms use same-origin requests and server-issued CSRF tokens. MongoDB stores accounts, rides, and bookings. Redis holds expiring server-side sessions and shared request, password, and MFA rate-limit counters. The browser receives an HttpOnly session cookie. Passwords use scrypt. Eligible legacy bcrypt hashes upgrade after sign-in. Authenticator secrets use AES-256-GCM encryption.

## Run locally

1. Install Node.js 24 and run `npm ci`.
2. Start MongoDB and Redis. Run `docker compose up -d` if both are provided by this project's Compose file, or use services already running on your machine.
3. Copy `.env.example` to `.env.local` and set the local connection URLs. Generate two independent values with the following command, using one for each secret field.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
4. Run `npm start` and visit `http://localhost:3000`.

Use `npm run dev` for automatic JSX rebuilds and server restarts.

Dependency installation builds the React server and browser bundles. Run `npm run build` to rebuild them after editing JSX without the watcher.

The local server reads `.env.local` before `.env`. Environment variables set in the shell take priority. Restart the development command after editing environment files.

Use `npm test` to check HTTP security controls, React rendering, and account security helpers. Set `TEST_MONGO_URI` and `TEST_REDIS_URL` to dedicated test services to include the database-backed flows. The integration tests create and clean up their own MongoDB database and use a dedicated Redis namespace.

## Release requirements

- For an existing Render web service, set the build command to `npm ci --omit=dev` and the start command to `npm start`. The repository's install hook also builds the bundles when the service uses `npm install`.
- Connect and verify a custom domain over HTTPS, then set `APP_ORIGIN` to its exact HTTPS origin. The Render Blueprint disables automatic deploys.
- In the existing Render web service, add `APP_ORIGIN` under **Environment**. Use a value like `https://rides.example.com` without a path or trailing slash. Choose **Save only** to record the setting while the release is on hold.
- Provision private, authenticated MongoDB and Redis instances with application-scoped credentials. Configure the runtime secrets using the host’s secret settings. Existing sessions will require sign-in after the change. Keep the MFA encryption key stable for enrolled accounts.
- Review the Privacy Policy and Terms and Conditions with the operator’s identity, privacy contact, retention and deletion process, and applicable jurisdiction before publishing.
- Verify the site from the custom domain, including the favicon, both legal links, signup, MFA and recovery login, and driver and passenger permissions.

The application uses MongoDB document filters for ownership checks. PostgreSQL row-level security would require a database migration. There are no upload or inbound webhook routes. Payment coordination happens outside WayMate.

## Resume example

Built a full-stack ride-sharing app with React, Express, MongoDB, and Redis. Implemented atomic seat reservations, role-scoped booking and cancellation, Redis-backed sessions and rate limits, and authenticator-app MFA with single-use recovery codes.
