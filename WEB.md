# Paisa on the web (PWA)

The same codebase that builds the Android and iOS apps also builds a web app. On an
iPhone it can be added to the home screen and opens full-screen like an app, with no
Expo Go, App Store or Apple Developer account needed.

| | |
|---|---|
| Planned URL | `https://app.tushankar.online` |
| API | `https://expense.tushankar.online/api/v1` (same as the native apps) |
| Build output | `dist/` (static files: upload them to any static host) |
| Routing | Single-page app (`app.json` → `web.output: "single"`). The host must send `index.html` for unknown paths. |

## Running it locally (Windows)

```powershell
cd expensetracker
npm install
npx expo start --web        # or: npm run web
```

It opens at `http://localhost:8081` and talks to the production API, so sign in with
your real account. Press `w` in the terminal if the browser does not open.

To test on your iPhone before deploying, start it with `npx expo start --web --lan`,
then open `http://<your-PC's-LAN-IP>:8081` in Safari. Two limits apply on plain
`http://`: Safari will not install it as a real PWA and the service worker does not
run. Everything else (layout, sign-in, keyboard, receipts) can be tested.

## Production build

```powershell
cd expensetracker
npm run build:web           # = npx expo export --platform web --clear
npm run serve:web           # serves dist/ at http://localhost:8082 with SPA fallback
```

`dist/` then contains:

```
dist/
  index.html          app shell (PWA + iOS meta tags, splash)
  manifest.json       web app manifest
  sw.js               service worker
  offline.html        shown when launched with no connection
  icons/              icon-192.png, icon-512.png (also maskable), apple-touch-icon.png
  favicon.ico
  _expo/static/...    JS + CSS, content-hashed
  assets/...          fonts and images, content-hashed
```

The API address is baked in at build time from `EXPO_PUBLIC_API_URL` in `.env`
(production by default). Rebuild after changing it.

## What was changed for the web

Everything is in this project. There is no separate web app, and the native apps
behave as before.

| File | Why |
|---|---|
| `public/index.html` | HTML template: viewport with `viewport-fit=cover` (notch and Dynamic Island safe areas), iOS home-screen meta tags, manifest link, theme colours, no white flash, splash. |
| `public/manifest.json`, `public/icons/*` | Installable PWA: name, standalone display, colours, 192/512 icons (also maskable), 180px Apple touch icon. All rendered from the existing app icon. |
| `public/sw.js`, `public/offline.html` | Offline fallback page. Caches only the content-hashed build files. Never caches API responses. |
| `src/services/pwa.ts` / `pwa.web.ts` | Registers the service worker (production web only), hides the splash, keeps the browser chrome colour in step with the theme. No-ops on iOS/Android. |
| `src/navigation/linking.ts` | URL for every screen (`/activity`, `/transactions/:id`, `/settings`, …): browser back button, reloads and shared links work. Also handles `paisa://` links in the native apps. |
| `src/utils/alert.ts` | `showAlert()` replaces `Alert.alert()`. react-native-web's `Alert` is an empty function, so sign-out and every delete confirmation silently did nothing in a browser. Native still gets the native dialog. |
| `src/api/uploads.ts` | On the web the picked image is read into a `Blob` before upload to Cloudinary. The native `{ uri, name, type }` form part does not exist in browsers. |
| `src/services/exportFile.web.ts` | CSV export: iOS share sheet (Save to Files, Mail…) via the Web Share API, or a normal download on desktop. |
| `src/utils/useWebKeyboardInset.ts` | Lifts the bottom sheet and the assistant's composer above the iPhone keyboard (Safari does not resize the page for it). Returns 0 on native. |
| `src/components/ui/BottomSheet.tsx` | Keyboard lift, plus the sheet keeps the 560px content-column width on wide desktop screens. |

Already in place before this work and reused as-is: react-native-web, the 560px
centred content column (`Screen`, tab bar), web focus and hover styles (`src/web.css`),
the `localStorage` fallback for the session tokens, and the SVG web resolver in
`metro.config.js`.

## Deploying to app.tushankar.online

Nothing below has been done yet. It is a checklist for when you are ready.

### Requirements for any host

1. **HTTPS is mandatory.** Service workers, "Add to Home Screen" as a standalone app
   and the camera picker all need a secure origin.
2. **SPA fallback.** Any path that is not a file must return `/index.html` with status
   200, otherwise reloading `/activity` or opening a shared link gives a 404.
3. **Caching.**
   - `/_expo/static/*` and `/assets/*`: `Cache-Control: public, max-age=31536000, immutable`.
   - `index.html`, `sw.js`, `manifest.json`: `Cache-Control: no-cache` (otherwise new
     releases do not reach people).
4. Serve `sw.js` from the site root, not a subfolder.

### Option A: nginx on the server that already runs the API (recommended)

A ready config is in `deploy/nginx/app.tushankar.online.conf`.

1. **DNS** (at your domain registrar or DNS provider): add an `A` record
   `app` → the server's IPv4 address (the same one `expense` points to). Add an
   `AAAA` record too if the server has IPv6. Wait until `nslookup app.tushankar.online`
   returns that address.
2. **Upload the build** from Windows (PowerShell, with OpenSSH):
   ```powershell
   npm run build:web
   ssh <user>@<server> "sudo mkdir -p /var/www/paisa-web && sudo chown <user> /var/www/paisa-web"
   scp -r dist/* <user>@<server>:/var/www/paisa-web/
   ```
3. **Certificate**: on the server, `sudo certbot certonly --nginx -d app.tushankar.online`
   (or `--webroot -w /var/www/certbot`).
4. **nginx**: copy the config to `/etc/nginx/sites-available/app.tushankar.online`,
   symlink it into `sites-enabled`, then `sudo nginx -t && sudo systemctl reload nginx`.
5. Open `https://app.tushankar.online` and sign in.

To release an update later, run steps 2 and 4's reload again. Hashed file names mean
old JS can be deleted or left in place.

### Option B: a static host (Cloudflare Pages, Netlify, Vercel)

Build command `npx expo export --platform web`, output directory `dist`. Add the SPA
rule for your host:

- **Netlify**: a `public/_redirects` file containing `/*    /index.html   200`.
- **Vercel**: `vercel.json` with `"rewrites": [{ "source": "/(.*)", "destination": "/" }]`.
- **Cloudflare Pages**: SPA fallback is automatic when there is no `404.html`.

Then add `app.tushankar.online` as a custom domain in the host's dashboard and create
the `CNAME` record it asks for. The host provides HTTPS.

### CORS

No change is needed for the app to work. The API currently allows every origin
(`CORS_ORIGINS=*`; confirmed with a preflight from `https://app.tushankar.online` on
2026-12-10). The native apps send no `Origin` header, so CORS never applies to them.

Optional hardening once the web app is live: on the server, set
`CORS_ORIGINS=https://app.tushankar.online,http://localhost:8081` in
`/var/www/expensetracker/server/.env` and `pm2 restart expense-api`. Keep
`localhost:8081` in the list if you want `npx expo start --web` to keep working
against production.

## Installing on the iPhone

1. Open `https://app.tushankar.online` in **Safari** (other browsers on iOS 16.3 and
   older cannot install web apps).
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch Paisa from the home-screen icon. It opens full-screen without Safari's
   address bar.
4. Sign in once. The session is kept in the installed app's own storage.

Note: iOS keeps a home-screen app's storage separate from Safari's, so signing in
inside Safari does not sign in the installed app, and vice versa.

## Known differences from the native app

- **Session storage**: tokens live in `localStorage`, not the iOS Keychain. Anyone
  with access to the unlocked phone and the app can use it, as with any website
  login. Sign out from Settings on shared devices.
- **iOS may clear the storage** of a home-screen app that is not opened for several
  weeks. You then sign in again. Nothing on the server is lost.
- **No haptics, no push notifications.** The in-app Alerts list still works.
- **Status bar text is white** (`black-translucent`, so the app runs edge-to-edge
  under the notch). With Paisa's light appearance the clock is harder to read. To
  change it, set `apple-mobile-web-app-status-bar-style` to `default` in
  `public/index.html`. The app then starts below a plain status bar, so remove and
  re-add the home-screen icon after redeploying (iOS reads this tag only at install).
- **Confirmations** (sign out, deletes) use the browser's own dialog.
- **Offline**: with no connection the app shows an offline page and returns by itself
  once the connection is back. There is no offline data entry.
- **Receipts**: the camera button opens the iPhone camera, and the attach button opens
  the photo library or Files.
