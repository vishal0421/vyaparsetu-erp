# Deployment Guide — VyaparSetu ERP

## 1. Current Deployed / Configured Resources

| Resource | Status | Details |
|---|---|---|
| Firebase Project | Connected | `mama-business-management` |
| Cloud Firestore Database | Provisioned | `ai-studio-eeeaaffd-6993-4596-b792-42578e006db7` |
| Firestore Security Rules | **Deployed** | `/firestore.rules` validated & deployed |
| Full-Stack Express + Vite Server | Running locally | `server.ts` on port `3000` |
| Firestore Composite Indexes | File Ready | `/firestore.indexes.json` (deploy via CLI below) |
| Firebase Storage Rules | File Ready | `/storage.rules` (deploy via CLI below) |

## 2. Production Build Command

```bash
npm run build
npm start
```

- `npm run build` compiles the Vite production frontend into `dist/` (including PWA manifest & service worker).
- `npm start` launches `server.ts`, which serves `dist/` static assets and `/api/*` backend routes on `process.env.PORT || 3000`.

## 3. Deploying to Render (Free Web Service)

VyaparSetu includes both the Vite React frontend (`dist/`) and the Express backend (`server.ts`) in a single Node.js web service (`render.yaml` is included).

- **Runtime**: Node `>=22.13.0` (configured in `package.json` `engines.node`)
- **Build Command**: `npm ci && npm run build` (or `npm install && npm run build`)
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`
- **Required / Optional Environment Variables on Render**:
  - `NODE_ENV=production`
  - `FIREBASE_PROJECT_ID=mama-business-management` (optional override; defaults to `firebase-applet-config.json`)
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional — required only for live invoice PDF emails)
  - `FIREBASE_SERVICE_ACCOUNT_JSON` (optional — only if you later add server-side Firebase Admin Firestore/Storage operations; token verification works without it)
  - Note: Render injects `PORT` automatically and `server.ts` binds to `0.0.0.0:process.env.PORT`.
  - **Important**: After Render assigns your `https://<your-service>.onrender.com` URL, add that domain to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.

## 4. Deploying Full-Stack App (Alternative: Cloud Run / Node Host)

Because VyaparSetu includes an Express backend (`server.ts`) for Firebase ID token verification, server-side PDF invoice generation, and SMTP email dispatch, deploy the Node.js server to Cloud Run (or any Node 20+ host) with these environment variables set in Secrets Manager:

- `NODE_ENV=production`
- `PORT=3000` (or platform-injected `PORT`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

### Optional: Firebase Hosting + Cloud Run Rewrite

If you want to serve the app on `https://mama-business-management.web.app`:
1. Deploy the Express server (`server.ts`) to Google Cloud Run (`vyaparsetu-erp`).
2. Configure `firebase.json` Hosting rewrite (`"**" -> run: { serviceId: "vyaparsetu-erp", region: "asia-south1" }`).
3. Run:
   ```bash
   firebase use mama-business-management
   firebase deploy --only firestore:indexes,storage,hosting
   ```

## 5. Optional Firebase Admin SDK IAM Note
- `verifyIdToken()` in `/server/firebaseAdmin.ts` works out-of-the-box using Google's public JWKS without extra IAM roles.
- If you later add server-side Admin SDK Firestore writes (e.g., scheduled background email cron jobs), grant your Cloud Run service account the `Cloud Datastore User` (`roles/datastore.user`) IAM role in Google Cloud Console.
