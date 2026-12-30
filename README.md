# Android token refresh demo backend

Node.js + Express + PostgreSQL backend for testing Android access-token expiry and refresh-token rotation.

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | No | Health check |
| POST | `/auth/login` | No | Login and issue token pair |
| POST | `/auth/refresh` | No | Rotate refresh token and issue new access token |
| GET | `/user/profile` | Bearer | Protected API |
| POST | `/auth/logout` | Bearer | Revoke supplied refresh token |

## Test account

- Username: `testuser`
- Password: `Password123!`

Change these using environment variables before sharing the deployment.

## Run locally

1. Install Node.js 20 or newer and PostgreSQL.
2. Create a database, for example `token_demo`.
3. Copy `.env.example` to `.env`.
4. Set `DATABASE_URL` and a long random `JWT_ACCESS_SECRET`.
5. Run:

```bash
npm install
npm run dev
```

The server starts on `http://localhost:3000`.

## Test with curl

Login:

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","password":"Password123!"}'
```

Copy `access_token` and `refresh_token` from the response.

Call protected endpoint:

```bash
curl http://localhost:3000/user/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

Refresh:

```bash
curl -X POST http://localhost:3000/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refresh_token":"YOUR_REFRESH_TOKEN"}'
```

The refresh response contains a new access token and a new refresh token. The old refresh token is revoked.

Try the old refresh token again. It should return `401` with `REFRESH_TOKEN_REUSE_DETECTED` and revoke the whole token family. Log in again after this test.

## Deploy to Render

1. Push this project to a GitHub repository.
2. Create a PostgreSQL database in Render.
3. Create a Render Web Service connected to the repository.
4. Set:
   - Build command: `npm install`
   - Start command: `npm start`
5. Add environment variables:
   - `DATABASE_URL`: Render PostgreSQL internal connection string
   - `JWT_ACCESS_SECRET`: long random secret (32+ characters)
   - `ACCESS_TOKEN_TTL_SECONDS`: `600`
   - `REFRESH_TOKEN_TTL_DAYS`: `30`
   - `TEST_USERNAME`: `testuser`
   - `TEST_PASSWORD`: choose a strong test password
   - `TEST_USER_ID`: `user-1001`
   - `NODE_ENV`: `production`
6. Deploy and test `https://YOUR-SERVICE.onrender.com/health`.

Use the deployed HTTPS base URL in Android.

## Android base URL

- Android emulator calling your local computer: `http://10.0.2.2:3000/`
- Physical Android device on the same Wi-Fi: `http://YOUR_COMPUTER_LAN_IP:3000/`
- Deployed server: `https://YOUR-SERVICE.onrender.com/`

For local HTTP testing, Android may require cleartext traffic to be enabled for the debug build only. Do not enable cleartext traffic for production.

## Important notes

- Refresh tokens are random opaque values. Only their SHA-256 hashes are stored in PostgreSQL.
- Refresh rotation is performed in a database transaction with row locking.
- Reuse of an already rotated token revokes its token family.
- This is a learning/test backend with one environment-configured test account, not a full identity platform.
- Before production use, add real user storage, rate limiting, brute-force protection, TLS-only deployment, structured audit logging, account/session management, secret rotation, and a deliberate policy for concurrent refresh retries.
- A client that loses the response after the server commits a refresh may retry the old token; strict reuse detection will revoke the family. Production systems often add a carefully bounded idempotency/grace strategy to handle this distributed-systems edge case.
