import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const ACCESS_TTL = Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 600);
const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30);

export function createAccessToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, tokenType: "access" },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: ACCESS_TTL, issuer: "android-token-demo", audience: "android-app" }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
    issuer: "android-token-demo",
    audience: "android-app"
  });
}

export function createRefreshToken() {
  return crypto.randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function refreshExpiryDate() {
  return new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function accessExpiresInSeconds() {
  return ACCESS_TTL;
}
