# Super Study Library — Firebase Setup & Deployment Guide (4 Steps)

This repository contains two standalone, directly linked apps:
- **`admin.html`** — Full Admin Portal (dashboard, Chart.js analytics, student access codes & WhatsApp share, seat grid, fees/expenses/enquiries, Manual + Bulk JSON mock test builder, live leaderboard, PDF/Note/Video manager, notices & slide bar, desk requests inbox, cloud bridge, backup/restore).
- **`student.html`** — Standalone Mobile-First Student App (zero admin code, zero Google Sync UI, simple Mobile + Access Code login, real-time Firestore sync, strict branch isolation, Digital Library ID with live IST countdown, expiry auto-lock, CBT mock test engine, mistake notebook, Drive/YouTube/chunked PDF reader, sanitized seat map, desk requests, receipts, PIN update).
- **`firestore.rules`** — Scoped Firestore Security Rules separating admin-only private collections from student-safe collections.

> **Local Mode works immediately:** Even before pasting Firebase keys, opening `admin.html` and `student.html` in the same browser syncs live via `localStorage` + `BroadcastChannel`.

---

## Step 1: Create a Free Firebase Project & Firestore Database
1. Open [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g. `super-study-library`). You can skip Google Analytics.
2. In the left menu, go to **Build → Firestore Database → Create database**.
3. Choose the closest region (`asia-south1 (Mumbai)` is best for India) and start in **Production mode**.
4. In the left menu, go to **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save**.
5. Go to the **Users** tab and click **Add user** to create your Admin email & password.

---

## Step 2: Paste the 6-Line `FIREBASE_CONFIG` in BOTH Files
1. In Firebase Console, click the **gear icon → Project settings → General → Your apps → Web (`</>`)**.
2. Register an app name (e.g. `Super Study Web`) and copy the 6-line `firebaseConfig` object.
3. Paste those exact 6 values into the `FIREBASE_CONFIG` constant near the top of `<script>` in **both**:
   - `admin.html`
   - `student.html`

```js
const FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef..."
};
```

---

## Step 3: Publish `firestore.rules` (Secure Production Rules)
1. Open `firestore.rules` from this repo and replace `'YOUR_ADMIN_EMAIL_HERE'` with the exact Admin email you created in Step 1.
2. In Firebase Console, go to **Firestore Database → Rules**, paste the contents of `firestore.rules`, and click **Publish**.

---

## Step 4: Host Free on GitHub Pages & Do the 1-Time Migration
1. Push `admin.html`, `student.html`, and `firestore.rules` to GitHub (`hemantsinghpatel2-a11y/super-study-library`).
2. In the GitHub repo, go to **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / root)**.
3. Your live HTTPS links will be:
   - Admin: `https://hemantsinghpatel2-a11y.github.io/super-study-library/admin.html`
   - Student: `https://hemantsinghpatel2-a11y.github.io/super-study-library/student.html`
4. Open `admin.html`, click **Local Mode / Cloud** (bottom-left sidebar):
   - Sign in with your Admin Firebase Email & Password.
   - Click **Push All Local Data (1-Time)** to populate Firestore.
   - In **Settings**, confirm the **Student App Link** points to your live `student.html` URL.
5. Share each student's **App Link + Mobile + Access Code** via the green **WhatsApp Share Code** button!

---

## Free-Tier PDF Tip (₹0 Storage)
- **PDFs ≤ 2.5 MB:** Upload directly inside `admin.html` — they auto-chunk into Firestore `material_chunks` and sync live to students.
- **PDFs > 2.5 MB & Videos:** Upload to Google Drive (*Share → Anyone with the link → Viewer*) or YouTube, and paste the link in `admin.html`. Both apps auto-convert Drive links to `/preview` and YouTube links to `/embed/` so **students never need Google Sign-in**.
