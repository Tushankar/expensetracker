# Paisa on the web (PWA)

The same codebase that builds the Android and iOS apps also builds a web app. On an
iPhone it can be added to the home screen and opens full-screen like an app, with no
Expo Go, App Store or Apple Developer account needed.

Paisa on the web is for phones. A desktop or laptop browser gets a landing page with
a QR code instead of the app.

| | |
|---|---|
| Planned URL | `https://app.tushankar.online` |
| API | `https://expense.tushankar.online/api/v1` (same as the native apps) |
| Build output | `dist/` (static files: upload them to any static host) |
| Routing | Single-page app (`app.json` → `web.output: "single"`). The host must send `index.html` for unknown paths. |

## Who sees what

| Visitor | Gets |
|---|---|
| Desktop or laptop browser (Chrome, Edge, Safari, Firefox), any window size | The QR landing page only, on every URL. Never the app. |
| iPhone or iPad in Safari | The app. A guide "Add Paisa to your Home Screen" opens once, about 2 seconds after the first visit, with the three Safari steps. iOS has no install button a website can trigger, so the guide says what to tap and does not pretend otherwise. |
| iPhone in Chrome, Firefox, or another in-app browser | The app. The guide says to open the address in Safari first. |
| Android phone or tablet in Chrome, Edge, or Samsung Internet | The app. When the browser offers installation, the guide has an **Install Paisa** button that opens the browser's real install dialog. Otherwise it shows the menu steps. After a successful install it says so and does not come back. |
| Installed app (launched from the home screen) | The app, with no install guide and no install row in Settings. |
| The Android and iOS native apps | Unchanged. None of this code is in their bundles. |

Closing the guide ("Got it", ✕, or a swipe down) counts as dismissing it, and it stays
closed. **Settings → App → Add to Home Screen** (or **Install Paisa** on Android) opens
it again. That row only appears in a phone browser tab.

How a device is classified (`detectWebSurface` in `src/services/pwa.web.ts`), in order:

1. Running as an installed app (`display-mode: standalone`, or `navigator.standalone` on iOS) → app.
2. iOS or Android. iPadOS reports itself as a Mac, so "Mac with touch points" counts as iOS → app.
3. Client hints say mobile (`navigator.userAgentData.mobile`) → app.
4. A mobile user agent together with a touch screen or a handheld-sized screen → app.
5. A finger-first pointer (`pointer: coarse` and `hover: none`) on a screen no wider
   than 1024px on its short side, which covers tablets with unusual user agents → app.
6. Anything else → the desktop page.

The window size alone never decides, so a narrow desktop window still gets the QR page.

The QR code is generated in the page from the app's URL (`src/config/web.ts`). It is
`https://app.tushankar.online` unless `EXPO_PUBLIC_WEB_URL` is set when building,
which is useful for a staging address.

## Running it locally (Windows)

```powershell
cd expensetracker
npm install
npx expo start --web        # or: npm run web
```

It opens at `http://localhost:8081` and talks to the production API, so sign in with
your real account. Press `w` in the terminal if the browser does not open.

On a computer this shows the QR landing page, as production would. To work on the
app itself from the desktop, open `http://localhost:8081/?view=app`
(`?view=desktop` forces the landing page). The override exists only in development
builds. You can also use the browser's device toolbar with a phone profile.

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

`serve:web` is a small Node script (`scripts/serve-web.mjs`) with no dependencies and
no download, for local checks only. It is not a production server.

If the export ever stops with "Segmentation fault" while it rebuilds its cache, run it
again. This happened twice in about six runs during this work and never after a retry.
It may be OneDrive syncing the project folder while Metro writes its cache, but that
is not confirmed. Pausing OneDrive sync during builds, or keeping the project outside
OneDrive, would rule it out.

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
| `src/components/pwa/WebGate.web.tsx` (`WebGate.tsx` on native) | Chooses between the desktop page and the app plus install guide, once per page load. On native it only renders the app. |
| `src/components/pwa/DesktopLanding.tsx`, `QrCode.tsx` | The desktop QR page. The QR is drawn as SVG from `qrcode-generator` (MIT, no dependencies), with error correction level H so the centred Paisa mark does not affect scanning. |
| `src/components/pwa/InstallGuide.tsx`, `src/store/installStore.ts` | The iPhone and Android install guide, with its own illustrations, plus whether it was dismissed or the app installed (kept in `localStorage`). |
| `src/services/pwa.web.ts` | Also does device detection, catches Chrome's `beforeinstallprompt` and `appinstalled` events, and triggers the install dialog. |
| `src/config/web.ts` | The web app's URL, used for the QR code and deep links. |
| `src/screens/SettingsScreen.tsx` | "Add to Home Screen" / "Install Paisa" row that reopens the guide, shown only in a phone browser tab. |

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

The app explains this by itself on the first visit (see "Who sees what"). Manually:

1. Open `https://app.tushankar.online` in **Safari** (other browsers on iOS 16.3 and
   older cannot install web apps). On a computer, scan the QR code on the landing page
   with the iPhone camera.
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

## What was tested, and how

Run locally in Playwright, against a local copy of the API with a throwaway in-memory
database. The production database was not touched.

- **Desktop Chrome, desktop Edge, and Safari on a Mac without touch**: the QR page is
  shown even on a deep link such as `/activity`, and in a 700px-wide window. The QR
  was read back from a screenshot with a QR decoder and gives exactly
  `https://app.tushankar.online`. No console errors.
- **iPhone Safari** (WebKit with an iPhone user agent and touch): the app is shown. The
  guide opens with the three steps and no install button. "Got it" closes it, it stays
  closed after a reload, and the Settings row reopens it. Chrome on iPhone is told to
  use Safari.
- **Android Chrome** (with a simulated `beforeinstallprompt`): the app is shown, with
  an **Install Paisa** button. The browser's own banner is suppressed, and the button
  calls the browser's install prompt exactly once. After `appinstalled`, the guide
  closes, "Paisa installed" is shown, and it does not return after a reload. Without
  the event, the guide shows the manual menu steps instead.
- **Installed iPhone app and installed Android app** (simulated standalone mode): the
  app is shown with no guide and no install row in Settings.
- **iPad** (reported as a Mac with touch) and an **Android tablet**: the app is shown.
- The existing app flows (sign in, add, edit, delete, receipt upload, reload, deep
  links, sign out) still pass in Chrome and WebKit.
- The Android and iOS native bundles still build, and none of the landing page, QR
  library, or install guide code is in them.
- The real `dist/` build, against the real production API: a sign-in with an address
  that does not exist reaches the API (CORS allowed), and the error is shown. A failed
  sign-in only reads, so no data changed.

Not tested: a real iPhone or Android phone, a real install, or scanning the QR with a
phone camera. Safari was approximated with Playwright's WebKit on Windows. That build
does not draw `backdrop-filter`, so sheets appeared see-through in its screenshots;
real Safari blurs them. Check these on real phones after deploying.
