# Backend Setup

Needs Bun and Docker.

```sh
cd backend
bun install
docker compose -f docker-compose.infra.yml up -d
```

Create `backend/.env`:

```sh
DATABASE_URL=postgresql://coursefisher:coursefisher@localhost:5433/coursefisher
BETTER_AUTH_SECRET=any-long-random-string
BETTER_AUTH_URL=http://localhost:3001
DASHBOARD_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000
RUSTFS_ENDPOINT=http://localhost:9000
RUSTFS_ACCESS_KEY_ID=coursefisher
RUSTFS_SECRET_ACCESS_KEY=coursefisher-secret
RUSTFS_BUCKET=coursefisher
RUSTFS_PUBLIC_URL=http://localhost:9000/coursefisher
GOOGLE_CLIENT_ID=dummy
GOOGLE_CLIENT_SECRET=dummy
```

```sh
bun run db:migrate:deploy
bun run db:seed
bun run start:dev
```

API: http://localhost:3001 · Docs: http://localhost:3001/docs
