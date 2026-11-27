# HAZED.STUDIOS — website

React + TypeScript + Vite storefront, deployed on **Vercel**, with **Supabase** for products, stock and orders.

## Run locally

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

`npm run build` type-checks and builds to `dist/`. `npm run lint` runs oxlint.

## Folders

| Path | What it is |
| --- | --- |
| `src/` | The website (pages, cart, checkout, hidden admin panel) |
| `api/` | Vercel serverless functions: contact form, order email, Flottex shipping, admin analytics |
| `api/_lib/` | Shared helpers for the API (not deployed as routes) |
| `public/images/` | Original photos. `public/images/opt/` holds the web-optimised copies the site actually uses |
| `server/` | Old local Express + MySQL server — **not used in production** |
| `shopify-theme/` | Shopify (Dawn-based) version of the store. Run `python zip.py` to rebuild `hazed-studios-theme.zip` |

## Environment variables

See `.env.example`. Anything starting with `VITE_` is public (it is shipped to the browser).
Secrets (`EMAIL_APP_PASSWORD`, `FLOTTEX_*`, `SUPABASE_SERVICE_ROLE_KEY`, `VERCEL_TOKEN`) must only be set in Vercel's
environment variables, never with a `VITE_` prefix.

## Admin

Open the admin login with `Ctrl + Shift + A`, by typing `hazedadmin`, or by tapping the footer brand name 7 times.
Login uses the Supabase account `admin@hazedstudios.com`.
