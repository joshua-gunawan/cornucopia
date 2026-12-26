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

## UI spacing

Use the shared 4, 8, 12, 16, 24, 32, and 48 px scale in [theme.css](theme.css). Component tokens set the recurring distances.

| Use | Token | Desktop | Mobile |
| --- | --- | ---: | ---: |
| Compact row padding, top and bottom | `--space-row-block` | 4 px | 4 px |
| Gap between columns in a compact row | `--space-row-gap` | 8 px | 8 px |
| Gap between form fields | `--space-form-gap` | 12 px | 12 px |
| Standard card padding | `--space-card-padding` | 24 px | 16 px |
| Gap between dashboard cards | `--space-section-gap` | 24 px | 12 px |
| Gap between filter chips | `--space-chip-gap` | 4 px | 4 px |

Recent expenses and Transactions share the expense row. Transaction text can wrap when it needs more room. Reuse `.chip-strip` for filters that should stay on one line and scroll inside their container.

## Import a reviewed month

In Cornucopia, choose a budget cycle and open Account → Import budgets and expenses. Upload a reviewed UTF-8 CSV or an Excel (.xlsx) workbook with the same columns on its first worksheet. Preview the rows before confirming the import.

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

## Import asset snapshots

In Assets → Holdings → Import CSV, preview and confirm a file with `date,name,platform,kind,classification,amount_idr`. Use YYYY-MM-DD dates and whole rupiah without grouping separators. For a cash payable, set `classification` to `current` and enter a negative amount such as `-150000`. The payable reduces your current asset total.

## Download the monthly Excel report

Select a budget cycle and open Account → Export Excel. Review the totals and adjust any export categories before downloading. Category changes in the preview apply to that workbook. The export uses thousands of rupiah and the signed-in user's income, purchases, personal allocations, and contributions to shared pockets. A purchase covered by an allocation in the workbook shows its actual charge in Notes. The report preview also shows actual net spending across all purchases.

Account → Export CSV downloads expenses for the selected cycle. On Transactions, the active scope and category filters also apply to the export.

## Spending review and monthly assets

In Expenses → Spending review, YTD compares matching calendar dates and TTM compares consecutive sets of 12 completed budget cycles. Download Excel review exports the selected comparison window and scope.

Assets → Monthly summary shows the change in personal holdings. Each valuation uses the most recent record on or before its cutoff. Review the valuation dates when a balance was carried forward or a comparison is partial. Enter the acquisition date for a genuinely new holding to confirm a zero opening value.

### Spending review acceptance criteria

1. Expenses → Spending review shows **Category waterfall** immediately after the period totals in both YTD and TTM, ahead of Monthly spending and the Category drivers table. Its heading is visible on opening the review at 320 × 850 px.
2. When both periods have different category totals, the waterfall ranks the three largest absolute changes, groups remaining changes in Others, and ends at the net change. Shares use absolute category movements before offsets and add up to 100% before rounding.
3. With records in one period, the chart shows that period’s spending and names the missing period. If both periods have identical category totals, the chart shows selected-period spending. Empty and masked views show explicit status messages.
4. **Total spending** includes your personal and unbudgeted expenses plus all shared-pocket expenses. A shared expense you logged appears once. Another account’s private expenses are excluded. The same scope applies to the chart, totals, and downloaded Excel review.
5. At 320 px and 390 px, review table amounts use compact K, M, and B notation and fit on one line. Desktop tables show exact amounts.

Run `npm test` for calculation checks. Install Chromium with `npx playwright install chromium`, then run `npm run test:browser` for the acceptance tests. An existing Chromium binary can be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

## Forwarded Gmail alerts

Each signed-in account can create and revoke its own relays in **Suggestions → Email relays**. To route alerts to Joshua, create the relay while signed in as Joshua. To route alerts to Marianna, create it while signed in as Marianna. Start a separate Apps Script project for each inbox and label mapping.

1. In the forwarding inbox, create a Gmail filter that labels the purchase alerts for this account. Use `Cornucopia-Bank-Alerts`, or use distinct labels when multiple owners share the same forwarding inbox. Make sure those filters do not overlap.
2. Create a relay in Cornucopia with the forwarding address and the exact Gmail label. Copy the five values shown after creation. Cornucopia shows the secret once. If you lose it, revoke the relay and create a new one.
3. While signed in to the forwarding inbox, create an Apps Script project and copy in [Code.gs](tools/gmail-relay/Code.gs) and [appsscript.json](tools/gmail-relay/appsscript.json). Enable the manifest in Apps Script Project Settings if hidden. Add the five values to Script Properties.
4. Run `installBankAlertRelay` once and grant Gmail read access. It checks the configured label every 15 minutes from installation onward. To test, forward a fresh alert, confirm Gmail applied the label, and run `relayBankAlerts` manually. Check the current cycle’s Suggestions under the account that created the relay.

The relay creates private drafts. Confirm each draft to post it as an expense. Review the inferred amount and merchant. Drafts use the Gmail receipt date in Jakarta time. Verification alerts or alerts without a recognized amount are skipped. The same Gmail message creates at most one draft per owner.

If the trigger completes but creates no drafts, open its execution log. The `Bank alert relay` line shows the scan window and counts for Gmail matches, out-of-window messages, unparsed alerts, previously processed messages, and new drafts. To recheck labeled mail received in the last 24 hours, run `replayRecentBankAlerts` once from the editor. It uses the same deduplication and leaves the scheduled scan window intact. Save the latest `Code.gs` in the existing project to get these changes. The time-driven trigger runs the saved code.

Existing relays configured through `GMAIL_SUGGESTION_*` or `GMAIL_MARIANNA_*` still work. New mappings are stored in the app database and require no Vercel variables. To retire a legacy relay, remove its Apps Script trigger after verifying its replacement.
