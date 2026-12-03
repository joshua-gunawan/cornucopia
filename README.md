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

## Import a reviewed month
Run the importer on your computer from this checkout with Node 24 and `npm ci`. Set the destination database URL and token in the ignored .env file. Open the app once as the intended Google user and create any missing pockets first. Keep financial CSVs outside the repo.

Save your reviewed worksheet as UTF-8 CSV. Example (fictional amounts):

```csv
source_row,action,scope,amount_idr,pocket,description,date,proposed_L1
3,income,personal,5000000,,Monthly pay,2026-11-27,Salary
11,allocation,personal,500000,Transport,Transport allocation,2026-11-27,Transport
44,expense,personal,350000,Transport,Petrol,2026-11-28,Transport
```

Use skip for pending rows and anything already entered manually. Each approved row represents one action. For a bill with separate allocation and payment, use distinct stable row IDs such as 11-plan and 11-paid. Savings allocations can target a savings pocket. Asset valuations and bank reconciliations use the Assets and Budgets screens. Income types are Salary, Bonus / THR and Others. Use full rupiah. Dates on expenses are preserved; income and allocations use the cycle argument.

```sh
npm run import -- preview ../review.csv you@example.com dec-2026 2026-11-28
npm run import -- apply ../review.csv you@example.com dec-2026 2026-11-28
```

Preview checks the target database and reports new totals without writing. Check personal/shared scope, pocket names, dates, totals, and manually entered transactions, then back up the database before apply. Approved rows commit together. Keep the same source ID and original row IDs on retries. Identical imported rows are skipped, changed imported rows raise an error, and existing funded pocket allocations are protected. Same-pocket allocations in one batch are summed. The importer cannot identify unrelated manual entries as duplicates.

## Forwarded Gmail alerts

The relay creates private suggestions. Confirming a suggestion in Cornucopia creates the expense. The forward-to inbox and Cornucopia owner are configured independently.

1. Set `GMAIL_SUGGESTION_OWNER_EMAIL` in Production to Joshua's full Cornucopia sign-in address (the `joshuagnwn` account). Ensure it is in `ALLOWED_EMAILS` and has signed in to the stable database. Set `GMAIL_SUGGESTION_SECRET` to a random secret of at least 32 bytes, then deploy.
2. In `joshuadanmarianna@gmail.com`, create a Gmail filter that applies the `Cornucopia-Bank-Alerts` label to the forwarded purchase notifications you want to process.
3. Under that inbox account, create a Google Apps Script project. Copy [Code.gs](tools/gmail-relay/Code.gs) and [appsscript.json](tools/gmail-relay/appsscript.json) into it. Enable the manifest in Apps Script Project Settings if it is hidden. Set Script Properties `CORNUCOPIA_ORIGIN` to the production HTTPS origin without a trailing slash and `CORNUCOPIA_RELAY_SECRET` to the same secret.
4. Run `installBankAlertRelay` once and grant Gmail read access. The script checks the forwarding inbox every 15 minutes from installation onward. To test, forward a sample alert with a rupiah amount after installation, confirm Gmail labeled it, and run `relayBankAlerts` manually. Check Suggestions in the current cycle while signed in as Joshua. The same Gmail message ID creates at most one draft.

Alert amounts and merchant details are inferred from text, so review them before approval. Drafts use the Gmail receipt date in Jakarta time. Gmail alerts with no recognized rupiah amount or that look like verification messages are skipped. The relay reads only labeled messages through the Gmail API.

### Add Marianna’s separate forwarding inbox

1. In Vercel Production, set `GMAIL_MARIANNA_OWNER_EMAIL` to `marianna.kurniadi@gmail.com` and `GMAIL_MARIANNA_SECRET` to a new secret distinct from Joshua’s. Ensure Marianna is in `ALLOWED_EMAILS` and has signed in once, then deploy.
2. In Marianna’s forwarding inbox, use the `Cornucopia-Bank-Alerts` label. Create a separate Apps Script project while signed in to that inbox and use the same [Code.gs](tools/gmail-relay/Code.gs) and [manifest](tools/gmail-relay/appsscript.json).
3. In that project’s Script Properties, set `CORNUCOPIA_ORIGIN` to the same production origin, `CORNUCOPIA_RELAY_SECRET` to Marianna’s relay secret, `CORNUCOPIA_RELAY_ROUTE` to `marianna`, and `CORNUCOPIA_MAILBOX_EMAIL` to her actual forwarding inbox address.
4. Run `installBankAlertRelay`. Forward and label one fresh test alert, run `relayBankAlerts`, then open Suggestions in Marianna’s Cornucopia account. Each route accepts its own secret and assigns drafts to its configured account. Joshua’s existing script can keep its current properties.
