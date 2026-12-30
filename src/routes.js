import express from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { pool } from "./db.js";
import {
  accessExpiresInSeconds,
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  refreshExpiryDate
} from "./tokens.js";
import { requireAuth } from "./auth.js";

export const router = express.Router();

const testUser = {
  id: process.env.TEST_USER_ID || "user-1001",
  username: process.env.TEST_USERNAME || "testuser",
  password: process.env.TEST_PASSWORD || "Password123!"
};

const testPasswordHash = bcrypt.hashSync(testUser.password, 10);

function tokenResponse(user, refreshToken) {
  return {
    token_type: "Bearer",
    access_token: createAccessToken(user),
    refresh_token: refreshToken,
    expires_in: accessExpiresInSeconds()
  };
}

router.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

router.post("/auth/login", async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};

    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({
        code: "INVALID_REQUEST",
        message: "username and password are required."
      });
    }

    const passwordMatches =
      username === testUser.username &&
      await bcrypt.compare(password, testPasswordHash);

    if (!passwordMatches) {
      return res.status(401).json({
        code: "INVALID_CREDENTIALS",
        message: "Username or password is incorrect."
      });
    }

    const refreshToken = createRefreshToken();
    const tokenHash = hashRefreshToken(refreshToken);
    const familyId = crypto.randomUUID();

    await pool.query(
      `INSERT INTO refresh_tokens
       (id, user_id, family_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), testUser.id, familyId, tokenHash, refreshExpiryDate()]
    );

    return res.json(tokenResponse(testUser, refreshToken));
  } catch (error) {
    next(error);
  }
});

router.post("/auth/refresh", async (req, res, next) => {
  const rawToken = req.body?.refresh_token;

  if (typeof rawToken !== "string" || rawToken.length < 20) {
    return res.status(400).json({
      code: "REFRESH_TOKEN_REQUIRED",
      message: "A valid refresh_token is required."
    });
  }

  const oldHash = hashRefreshToken(rawToken);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT id, user_id, family_id, token_hash, expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [oldHash]
    );

    const current = result.rows[0];

    if (!current) {
      await client.query("ROLLBACK");
      return res.status(401).json({
        code: "REFRESH_TOKEN_INVALID",
        message: "Refresh token is invalid."
      });
    }

    if (current.revoked_at) {
      // Reuse of a rotated token: revoke every token in this token family.
      await client.query(
        `UPDATE refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE family_id = $1`,
        [current.family_id]
      );
      await client.query("COMMIT");

      return res.status(401).json({
        code: "REFRESH_TOKEN_REUSE_DETECTED",
        message: "A previously used refresh token was presented. Please log in again."
      });
    }

    if (new Date(current.expires_at).getTime() <= Date.now()) {
      await client.query(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`,
        [current.id]
      );
      await client.query("COMMIT");

      return res.status(401).json({
        code: "REFRESH_TOKEN_EXPIRED",
        message: "Refresh token has expired. Please log in again."
      });
    }

    const newRefreshToken = createRefreshToken();
    const newHash = hashRefreshToken(newRefreshToken);
    const newId = crypto.randomUUID();

    await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(), replaced_by_hash = $2
       WHERE id = $1`,
      [current.id, newHash]
    );

    await client.query(
      `INSERT INTO refresh_tokens
       (id, user_id, family_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [newId, current.user_id, current.family_id, newHash, refreshExpiryDate()]
    );

    await client.query("COMMIT");

    const user = {
      id: testUser.id,
      username: testUser.username
    };

    return res.json(tokenResponse(user, newRefreshToken));
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});

router.get("/user/profile", requireAuth, (req, res) => {
  res.json({
    id: req.user.id,
    username: req.user.username,
    name: "Android Token Demo User",
    email: "testuser@example.com",
    message: "You accessed a protected endpoint successfully."
  });
});

router.post("/auth/logout", requireAuth, async (req, res, next) => {
  try {
    const rawToken = req.body?.refresh_token;

    if (typeof rawToken === "string" && rawToken.length > 20) {
      const hash = hashRefreshToken(rawToken);
      await pool.query(
        `UPDATE refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE token_hash = $1 AND user_id = $2`,
        [hash, req.user.id]
      );
    }

    return res.json({ message: "Logged out. Refresh token revoked if supplied." });
  } catch (error) {
    next(error);
  }
});
