# Cornucopia
Private household finance app. Expenses, drafts, budgets and asset snapshots use SQLite. No AI service or ChatGPT subscription is required.

## Google login
Create a Google OAuth web application in Google Cloud. Register the exact redirect URI `https://YOUR-HOST/auth/callback` (local development supports `http://localhost:3000/auth/callback`). Add both Google accounts as test users if the consent screen is in testing. Set APP_ORIGIN to the canonical origin, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the OAuth credentials, and ALLOWED_EMAILS to your two verified email addresses separated by a comma. Keep all secrets on the server. Each user is identified by Google's stable subject. A persistent HttpOnly session cookie lasts 90 days; logout revokes it. Removing an email from the allowlist takes effect on the next request after configuration reload.

## VPS
Install Node 24. Copy .env.example to .env, fill in the settings, and set DATABASE_URL to a file URL on persistent writable storage, e.g. file:/var/lib/cornucopia/finance.db. Run npm ci and npm start. Run the service under a process manager and reverse proxy HTTPS to 127.0.0.1:3000. Back up SQLite with its online backup facility. Tables are initialized at first request.

## Vercel Hobby
Import this repo as an Express app with Node 24. Configure the same environment variables in production. Use a remote libSQL database (for example Turso), its libsql:// URL and a read/write DATABASE_AUTH_TOKEN. The function filesystem cannot persist household data. Set APP_ORIGIN and the Google callback to the stable production domain before signing in. Deploy after setting environment variables. Provider usage limits apply.

## Existing Sites data
This deployment starts with a separate database. The original Sites app and its data remain on Sites. Before switching household records, export/back up the old database and map each old owner's ID to the matching Google subject across the owner columns; preserve budget IDs referenced by limits and expenses. Do not import authentication sessions. Verify both private and shared balances before retiring Sites.

## Checks
Run npm test and npm run build. Quick Add and alert parsing use ordinary code, with no model endpoint or API key.
