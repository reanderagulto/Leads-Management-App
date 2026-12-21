# Leads management: security core

## Setup (Node 22.18+)

1. `npm install`, copy `.env.example` to `.env.local` and fill it in (URL, anon key, service role key).
2. `npx supabase init`, `npx supabase link`, `npx supabase db push`.
3. In Supabase Auth, turn off public sign-ups, add your user, then run:
   `update profiles set role = 'superadmin' where email = 'you@example.com';`
4. Make a key: `node -e "import('./src/lib/leads.ts').then(m=>console.log(m.generateKey()))"`
5. Add a site and the key's prefix and hash:
   ```sql
   with s as (insert into websites (name, domain) values ('Example', 'example.com') returning id)
   insert into api_keys (website_id, name, key_prefix, key_hash) select id, 'Main', '<key_prefix>', '<key_hash>' from s;
   ```
6. `npm run dev`. Deploy on any Next.js host with the same two variables.

## API

`POST /api/v1/leads` with `X-API-Key`, optional `Idempotency-Key`. JSON body, 32 KB max.
`form_name` and either `email` or `phone` are required. Limit: 60 requests per minute per key.

    curl -X POST http://localhost:3000/api/v1/leads -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
      -d '{"form_name":"Contact","email":"john@example.com"}'

Status codes: 201, 400, 401, 403, 413, 422, 429, 500.

**Call it from your site's server.** A key placed in browser JavaScript is public; the Origin check does not stop scripts.

## Auth

Add `<your-url>/reset` to the Supabase Auth redirect URLs.

## Still to build

Site Manager, users, API key and log screens, documentation page, settings, export permission.
