# Vercel Quick Deploy (Zero Server Needed)

This project deploys as a single **Vercel** app (Hobby tier supported):
- Public Website (`/`), CRM (`/app`), and Website Admin (`/admin`) serve from `dist/`.
- Express API (`/api/*`) runs automatically as a serverless function via `api/index.js`.
- PostgreSQL stays on Neon and uploads use Vercel Blob (Private).

---

## 1. Run the One-Command Pre-Flight Generator

```powershell
cd "c:\Users\graph\OneDrive\Desktop\Abimanyu\QAROO\qaroo-india"
npm run deploy:prepare
```

This checks every build/asset requirement, protects your secrets, and creates a git-ignored **`.env.vercel.production`** file containing strong production secrets (`JWT_ACCESS_SECRET`, `CRON_SECRET`, `OWNER_INITIAL_PASSWORD`) alongside your Neon `DATABASE_URL`.

---

## 2. Push to GitHub

```powershell
git push -u origin main
```

---

## 3. Connect & Deploy in Vercel (3 Clicks)

1. Go to **https://vercel.com/new** and import **`qaroo-india/QAROO`**
   - Framework Preset: **Vite** *(auto-detected)*
   - Build Command: **`npm run build`**
   - Output Directory: **`dist`**
2. Open your Vercel project's **Storage** tab → **Create Database → Blob** → choose **Private** → connect it to the project *(sets `BLOB_READ_WRITE_TOKEN` automatically)*.
3. Open **Settings → Environment Variables → Production** → click **Import `.env`** and upload **`.env.vercel.production`**.
   - *(Vercel sets `NODE_ENV=production`, `TRUST_PROXY=1`, `STORAGE_DRIVER=blob`, and `MAX_UPLOAD_MB=4` automatically.)*
4. Click **Deploy** (or **Redeploy** once after importing the env file).

---

## 4. Verify Live

- Health check: `https://<your-domain>/api/v1/health` → `"status": "ok"`
- Public Home & Placements: `https://<your-domain>/` and `https://<your-domain>/courses#placements`
- Owner Sign-In: `https://<your-domain>/app/super-admin/login` using `OWNER_EMAIL` & `OWNER_INITIAL_PASSWORD` from `.env.vercel.production`
- Optional Google Reviews: add `GOOGLE_PLACES_API_KEY` (+ optional `GOOGLE_PLACE_ID`) in Vercel Env Vars and redeploy.
