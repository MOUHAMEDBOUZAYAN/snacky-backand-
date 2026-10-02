# Snacky API

NestJS REST API for the Snacky snack shop — shared by the React Native app and Next.js admin dashboard. Postgres via Supabase + Prisma.

## Quick start

```bash
cp .env.example .env
# Set DATABASE_URL to your Supabase (or local Postgres) connection string

npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run start:dev
```

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/docs`
- Health: `http://localhost:3000/health`

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run start:dev` | Dev server with watch |
| `npm run prisma:migrate` | Create / apply migrations |
| `npm run prisma:seed` | Seed categories + menu items |
| `npm run prisma:studio` | Browse data in Prisma Studio |

## Modules

- **menu** — full CRUD (categories + items)
- **orders** / **reservations** / **auth** — stubs for next vertical slices

Zod schemas are exported from `src/schemas` for mirroring in the mobile app.
