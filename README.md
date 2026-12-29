# SurfProxyNet

## Setup
1. Supabase: create a project, open SQL Editor, paste schema.sql, Run.
2. Supabase > Authentication > URL Configuration: set Site URL to your Netlify address.
3. Supabase > Authentication: set up custom SMTP (e.g. Brevo or Resend). The built-in
   email service is very limited and not meant for real customers.
4. Netlify: deploy from GitHub or with the CLI (`npm i`, `npx netlify-cli deploy --prod`).
   Drag-and-drop upload will not run the functions.
5. Netlify environment variables: add everything in .env.example, then redeploy.
6. Sign up on the site with ADMIN_EMAIL first, confirm it, then open /admin.html.
7. Press "Sync stock" and check each product's API name matches its card.

Payments and buying are not built yet (Flutterwave comes next).
