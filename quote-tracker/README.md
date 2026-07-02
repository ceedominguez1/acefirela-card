# ACE Fire LA — Quote Follow-Up Dashboard

A static dashboard for the ACE Fire LA quotes sheet. No backend — it talks
directly to the Google Sheets API from the browser using your Google
account (OAuth), so it's fast and there's no Apps Script round trip.

Files:
- `index.html` — page shell
- `style.css` — styling
- `app.js` — all the logic (auth, data load, edit, notes)

## 1. One-time Google Cloud setup (~5 min)

1. Go to console.cloud.google.com → create a project (or pick an existing one).
2. **APIs & Services → Library** → search "Google Sheets API" → **Enable**.
3. **APIs & Services → OAuth consent screen**:
   - User type: External (or Internal if you're on Workspace).
   - Fill in app name ("ACE Quote Dashboard"), your email. Publish it, or
     add yourself/your team as test users if you keep it in Testing mode.
   - Scopes: you don't need to add `spreadsheets` here manually — it'll show
     up as a "sensitive scope" request the first time you sign in; approve it.
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Name: "ACE Quote Dashboard".
   - **Authorized JavaScript origins**: add your GitHub Pages URL, e.g.
     `https://yourusername.github.io` (no trailing slash, no path).
     If you use a custom domain, add that instead/also.
   - Leave "Authorized redirect URIs" empty — this flow doesn't need one.
   - Click Create. Copy the **Client ID** (looks like `xxxx.apps.googleusercontent.com`).
     You do **not** need the client secret — don't paste it anywhere in this app.

## 2. Deploy to GitHub Pages

1. Create a repo (can be private if you're on a paid plan that supports
   private Pages, otherwise public — remember: nothing secret lives in this
   code either way).
2. Push these three files (`index.html`, `style.css`, `app.js`) to the repo root
   (or a `/docs` folder — just point Pages at whichever you use).
3. Repo **Settings → Pages** → set source to your branch/folder → save.
4. Wait a minute, then open the URL GitHub gives you.

## 3. Configure the dashboard

1. Open the deployed page. It'll prompt you to open Settings automatically
   the first time.
2. Paste your **Client ID** from step 1.
3. Spreadsheet ID is pre-filled for the ACE Fire LA quotes sheet
   (`1MxU4WRuLojqFEBclaEJZTKODDOBArcywN9YR3EECW9w`) — change it if needed.
4. Sheet (tab) name defaults to `Quotes` — check this matches your actual
   tab name exactly (case-sensitive) if data doesn't load.
5. Set the "due within" day thresholds to match whatever you have configured
   in n8n for Text/Email/Call. These only control the highlighting in this
   dashboard — they don't talk to n8n.
6. Save, then click **Sign in with Google**.

## How editing works

- Click any row to open the detail panel.
- Each channel (Text / Email / Call) has its own field: type a short reason
  (e.g. "too high") and hit Save to mark it cancelled — this writes straight
  to that cell in the sheet, same as typing it in Sheets by hand.
- Clear the field and Save to reset a channel back to pending.
- Notes you add are timestamped (`M/D: your note`) and appended to the
  existing follow-up notes, matching your current format.

## Notes on access

- Anyone who signs in with a Google account that has edit access to the
  sheet can edit through this dashboard — it inherits normal Google Sheets
  permissions. Share the Pages URL only with people who should have that access.
- The OAuth Client ID is meant to be public (it's the standard way browser
  apps identify themselves to Google) — safe to have it visible in the page
  source. It's restricted to only work from the origins you listed in step 1.
