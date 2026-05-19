# Launch Guide

## Fastest Online Launch: Render

1. Create a GitHub account if you do not already have one.
2. Create a new repository, for example `ramsha-lifesciences`.
3. Upload this whole project folder to the repository.
4. Go to Render and create a new Web Service from that repository.
5. Use these settings:
   - Runtime: Node
   - Build command: `npm install --omit=dev`
   - Start command: `npm start`
6. Add environment variables:
   - `ADMIN_KEY`: a strong private password
   - `PORT`: leave blank unless the platform asks for it
7. Deploy the service.
8. Open the Render URL and test:
   - Home page
   - Product search
   - Inquiry form
   - AI assistant
   - Admin panel

## Connect ramshalifesciences.com

1. Open the domain provider where `ramshalifesciences.com` is purchased.
2. In the hosting platform, add a custom domain.
3. Copy the DNS records the platform gives you.
4. Add those DNS records in the domain provider.
5. Wait for DNS propagation.
6. Enable HTTPS/SSL in the hosting platform.

## Railway Alternative

1. Push the project to GitHub.
2. Create a Railway project from the GitHub repo.
3. Set start command to `npm start`.
4. Add `ADMIN_KEY` in variables.
5. Deploy.
6. Add custom domain and DNS records.

## VPS Alternative

Use this when you want JSON files to persist on disk without a database.

```bash
git clone YOUR_REPO_URL
cd ramsha-lifesciences
npm install --omit=dev
ADMIN_KEY="your-secure-key" PORT=4173 npm start
```

For always-on hosting, run behind a process manager such as PM2 and connect Nginx/Caddy for HTTPS.

## Before Public Launch

- Change `ADMIN_KEY`.
- Replace editable office address in `data/site.json`.
- Add real social media links.
- Replace placeholder logo concept with final logo assets.
- Add real product list, MOQ, document availability and disclaimers.
- Submit test inquiries and confirm they appear in admin.
- Export a backup using `GET /api/admin/export`.

