# Ramsha Lifesciences Platform

Full-stack website for Ramsha Lifesciences Pvt. Ltd. with a premium light 3D-style frontend, product catalog, start inquiry form, AI buyer assistant, newsletter capture, analytics, editable admin settings, CSV catalog export, and local JSON-backed data storage.

## Run Locally

```powershell
cd C:\Users\HrX\Documents\Codex\2026-05-17\https-chatgpt-com-share-6a09940e-53e0
npm start
```

If `npm` is not available, run Node directly:

```powershell
C:\Users\HrX\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe server.js
```

Open:

```text
http://localhost:4173
```

Default admin key:

```text
ramsha-admin-2026
```

Set `ADMIN_KEY` before launching online.

## Editable Data

- Company/contact/social/markets/services: `data/site.json`
- Product catalog: `data/products.json`
- Visitor inquiries: `data/inquiries.json`
- Newsletter subscribers: `data/newsletter.json`
- Analytics events: `data/analytics.json`

You can also edit key company details from:

```text
http://localhost:4173/#admin
```

## API Routes

- `GET /api/health`
- `GET /api/site`
- `GET /api/products`
- `GET /api/products/:id`
- `GET /api/catalog.csv`
- `POST /api/inquiries`
- `POST /api/newsletter`
- `POST /api/analytics`
- `POST /api/chat`
- `GET /api/admin/summary`
- `PUT /api/admin/site`
- `GET /api/admin/export`
- `GET /api/admin/inquiries.csv`

Admin routes require header:

```text
x-admin-key: your-admin-key
```

## Production Note

The current build uses JSON files for local persistence. That is simple and workable for a local/VPS launch. For a serious production launch on Render, Railway or similar platforms, connect Supabase/Postgres later so inquiries and analytics survive redeploys and horizontal scaling.

