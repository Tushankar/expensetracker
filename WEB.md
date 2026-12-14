# Paisa on the web (PWA)

The same codebase that builds the Android and iOS apps also builds a web app. On an
iPhone it can be added to the home screen and opens full-screen like an app, with no
Expo Go, App Store or Apple Developer account needed.

Paisa on the web is an app, not a website. It only runs once it has been added to the
home screen. A desktop or laptop browser gets a landing page with a QR code. A phone
or tablet browser tab gets a full-screen install screen. Sign-in and everything after
it appear only in the installed app.

| | |
|---|---|
| Planned URL | `https://app.tushankar.online` |
| API | `https://expense.tushankar.online/api/v1` (same as the native apps) |
| Build output | `dist/` (static files: upload them to any static host) |
| Routing | Single-page app (`app.json` → `web.output: "single"`). The host must send `index.html` for unknown paths. |

## Who sees what

| Visitor | Gets |
|---|---|
| Desktop or laptop browser (Chrome, Edge, Safari, Firefox), any window size | The QR landing page, on every URL. Never the app. |
| iPhone or iPad in Safari | The install screen: tap Share (under ••• on iOS 26) → Add to Home Screen → Add, with "leave Open as Web App on". |
| iPhone in Chrome (iOS 16.4 or later) | The install screen with Chrome's own steps: Share icon at the right of the address bar → Add to Home Screen → Add. |
| iPhone in Edge, Firefox or another browser (iOS 16.4 or later) | The same steps for that browser, plus a **Copy link** button and "or open it in Safari" in case the browser hides the option. |
| iPhone in an in-app browser (Instagram, Facebook, LinkedIn, X, Snapchat, TikTok, Google app…) or a non-Safari browser on iOS 16.3 or older | A notice that this browser can't add Paisa, a **Copy link** button, and the steps to open it in Safari. |
| Android phone or tablet | The install screen. When the browser offers installation there is an **Install Paisa** button that opens the browser's real install dialog; otherwise the ⋮ menu steps. After installing it says "Paisa is installed, open it from your home screen". |
| Installed app (launched from the home screen) | The app: sign-in, then everything else. |
| The Android and iOS native apps | Unchanged. None of this code is in their bundles. |

How a visitor is classified (`detectWebSurface` in `src/services/pwa.web.ts`), in order:

1. Running as an installed app (`display-mode: standalone`, or `navigator.standalone` on iOS) → app.
2. Not a phone or tablet (`isHandheld`: iOS, iPadOS reporting as a Mac with touch,
   Android, client hints saying mobile, a mobile user agent with touch or a small
   screen, or a finger-first pointer on a screen up to 1024px on its short side) → the
   desktop page.
3. A phone or tablet → the install screen.

The window size alone never decides, so a narrow desktop window still gets the QR page.

For development, `?view=desktop`, `?view=install` or `?view=app` forces one of the three
(only in a dev build; production ignores it).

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
| `public/splash/*`, `scripts/startup-images.mjs` | iOS launch images for every iPhone and iPad size, light and dark, rendered from the HTML splash. |
| `public/manifest.json`, `public/icons/*` | Installable PWA: name, standalone display, colours, 192/512 icons (also maskable), 180px Apple touch icon. All rendered from the existing app icon. |
| `public/sw.js`, `public/offline.html` | Offline fallback page. Caches only the content-hashed build files. Never caches API responses. |
| `src/services/pwa.ts` / `pwa.web.ts` | Registers the service worker (production web only), hides the splash, keeps the browser chrome colour in step with the theme. No-ops on iOS/Android. |
| `src/navigation/linking.ts` | URL for every screen (`/activity`, `/transactions/:id`, `/settings`, …): browser back button, reloads and shared links work. Also handles `paisa://` links in the native apps. |
| `src/utils/alert.ts` | `showAlert()` replaces `Alert.alert()`. react-native-web's `Alert` is an empty function, so sign-out and every delete confirmation silently did nothing in a browser. Native still gets the native dialog. |
| `src/api/uploads.ts` | On the web the picked image is read into a `Blob` before upload to Cloudinary. The native `{ uri, name, type }` form part does not exist in browsers. |
| `src/services/exportFile.web.ts` | CSV export: iOS share sheet (Save to Files, Mail…) via the Web Share API, or a normal download on desktop. |
| `src/utils/useWebKeyboardInset.ts` | Lifts the bottom sheet and the assistant's composer above the iPhone keyboard (Safari does not resize the page for it). Returns 0 on native. |
| `src/components/ui/BottomSheet.tsx` | Keyboard lift, plus the sheet keeps the 560px content-column width on wide desktop screens. |
| `src/components/pwa/WebGate.web.tsx` (`WebGate.tsx` on native) | Chooses between the desktop page, the install screen and the app, once per page load. On native it only renders the app. |
| `src/components/pwa/DesktopLanding.tsx`, `QrCode.tsx` | The desktop QR page (green and white split layout, scrolls in short windows). The QR is drawn as SVG from `qrcode-generator` (MIT, no dependencies), with error correction level H so the centred Paisa mark does not affect scanning. |
| `src/components/pwa/InstallScreen.tsx`, `src/store/installStore.ts` | The full-screen install screen with per-browser steps, illustrations and the Copy link fallback, plus whether Android reported the app installed (kept in `localStorage`). |
| `src/services/pwa.web.ts` | Also does device and iOS browser detection (Safari, Chrome, Edge, Firefox, in-app browsers, iOS version), catches Chrome's `beforeinstallprompt` and `appinstalled` events, and triggers the install dialog. |
| `src/config/web.ts` | The web app's URL, used for the QR code and deep links. |
| `src/config/credits.ts` | "Designed & developed by" name and email, shown on the sign-in screen, the install screen and the desktop page. |
| `src/screens/AuthScreen.tsx`, `AiChatScreen.tsx` | The keyboard no longer covers the fields: `KeyboardAvoidingView` uses padding on Android too (edge-to-edge Android does not resize the window), and on the web the focused field is scrolled above the keyboard. |

Already in place before this work and reused as-is: react-native-web, the 560px
centred content column (`Screen`, tab bar), web focus and hover styles (`src/web.css`),
the `localStorage` fallback for the session tokens, and the SVG web resolver in
`metro.config.js`.

## Launch and motion on the web

- **Launch.** iOS shows a launch image (`public/splash/`, linked in `index.html`)
  from the moment the home-screen icon is tapped. The HTML splash takes over at
  the same position, holds the mark for at least 700ms from the tap, then plays
  out (mark dips and lifts away, the app scales in beneath it). A hairline loading
  bar appears only if a launch takes more than about a second. The launch is
  always dark (as in the native app), whatever the phone's or the app's theme, so
  it looks identical every time. The app's own theme is revealed as it fades.
  Launch images have no light/dark condition on purpose: iOS does not reliably
  honour one, and when no image matches it shows a blank screen.
  After changing the splash, regenerate the launch images with
  `npx -y -p playwright@1.63.0 node scripts/startup-images.mjs`. iOS reads them
  when Paisa is added to the Home Screen, so remove and re-add the icon to see
  new ones.
- **Screens and tabs.** The native stack does not animate in a browser, so each
  screen is wrapped in a view tagged for a CSS entrance (`screenLayout` in
  `src/navigation/RootNavigator.tsx`, keyframes in `src/web.css`). Tabs fade
  through, with the previous tab hidden at once instead of ghosting underneath.
- **Content.** `Rise` blocks stagger in on the web with CSS (`[data-paisa-rise]`),
  once, after the launch splash has cleared. `webMotion()` in
  `src/components/ui/webMotion.ts` tags any view for these entrances.
- **Reduce Motion** in iOS or Android settings removes sliding, zooming and the
  error shake, but keeps fades and press feedback, as iOS itself does.
- **Resuming isn't launching.** Opening Paisa again from the app switcher (or
  shortly after leaving it) resumes where you were, with no splash, like any
  app. A deploy reaches an open app only after it is closed from the app switcher
  and opened again.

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
2. **Build on the server.** nginx serves `/var/www/expensetracker/dist`, the build
   output of the repo checkout the API already runs from (`dist/` is git-ignored):
   ```bash
   cd /var/www/expensetracker && git pull && npm ci && npm run build:web
   ```
3. **Certificate**: on the server, `sudo certbot certonly --nginx -d app.tushankar.online`
   (or `--webroot -w /var/www/certbot`).
4. **nginx**: copy the config to `/etc/nginx/sites-available/app.tushankar.online`,
   symlink it into `sites-enabled`, then `sudo nginx -t && sudo systemctl reload nginx`.
5. Open `https://app.tushankar.online` and sign in.

To release an update later, run step 2 again; no nginx reload is needed for new files.
Check it with `curl -s https://app.tushankar.online/ | grep -o 'index-[a-f0-9]*\.js'`:
the name changes with every build. Hashed file names mean old JS can be deleted or
left in place.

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

The install screen explains this by itself (see "Who sees what"). Manually:

1. Open `https://app.tushankar.online` in Safari, or in Chrome, Edge or Firefox on
   iOS 16.4 or later. On a computer, scan the QR code on the landing page with the
   iPhone camera.
2. Safari: tap **Share** (under **•••** on iOS 26) → **Add to Home Screen** → **Add**.
   Chrome: tap **Share** at the right of the address bar → **Add to Home Screen** → **Add**.
3. Launch Paisa from the home-screen icon. It opens full-screen without Safari's
   address bar.
4. Sign in there. The session is kept in the installed app's own storage.

## Known differences from the native app

- **Session storage**: tokens live in `localStorage`, not the iOS Keychain. Anyone
  with access to the unlocked phone and the app can use it, as with any website
  login. Sign out from Settings on shared devices.
- **iOS may clear the storage** of a home-screen app that is not opened for several
  weeks. You then sign in again. Nothing on the server is lost.
- **Haptics** work, through each browser's own route (`src/utils/haptics.web.ts`).
  Android browsers use the Vibration API. On iPhone (iOS 18 or later), Safari's
  only haptic is the tick of a switch control, so every press plays that one tick:
  there are no light/medium/heavy levels, and a haptic that follows a network
  request (such as "saved") is silent, because iOS only allows it during a tap.
- **No push notifications.** The in-app Alerts list still works.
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
- **Phone browser tabs** (WebKit and Chrome with phone user agents and touch): only the
  install screen is shown, never the sign-in screen, including on deep links.
  - iPhone Safari gets the Safari steps and the iOS 26 hints.
  - iPhone Chrome gets the Chrome steps.
  - Edge and Firefox get their steps plus Copy link.
  - Instagram's in-app browser gets the "can't add here" notice. Copy link was checked
    by reading the clipboard back: it holds `https://app.tushankar.online`.
  - Chrome on iOS 15 is told to use Safari.
- **Android Chrome** (with a simulated `beforeinstallprompt`): the **Install Paisa**
  button calls the browser's install prompt exactly once. After `appinstalled` the
  screen says Paisa is installed, also after a reload. Without the event, the menu
  steps are shown.
- **Installed iPhone app and installed Android app** (simulated standalone mode): the
  app is shown, starting at sign-in.
- **iPad** (reported as a Mac with touch) and an **Android tablet**: the install screen is shown.
- **Keyboard**: with a simulated iPhone keyboard, the last sign-up field ends above the
  keyboard.
- The existing app flows (sign in, add, edit, delete, receipt upload, reload, deep
  links, sign out), run as the installed app, still pass in Chrome and WebKit.
- The Android and iOS native bundles still build, and none of the landing page, QR
  library, or install screen code is in them.
- The real `dist/` build, against the real production API: a sign-in with an address
  that does not exist reaches the API (CORS allowed), and the error is shown. A failed
  sign-in only reads, so no data changed.

Not tested: a real iPhone or Android phone, a real install, or scanning the QR with a
phone camera. Safari was approximated with Playwright's WebKit on Windows. That build
does not draw `backdrop-filter`, so sheets appeared see-through in its screenshots;
real Safari blurs them. Check these on real phones after deploying.
