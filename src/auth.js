import { verifyAccessToken } from "./tokens.js";

export function requireAuth(req, res, next) {
  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return res.status(401).json({
      code: "ACCESS_TOKEN_MISSING",
      message: "A Bearer access token is required."
    });
  }

  try {
    const payload = verifyAccessToken(match[1]);
    if (payload.tokenType !== "access") {
      throw new Error("Wrong token type");
    }
    req.user = {
      id: payload.sub,
      username: payload.username
    };
    next();
  } catch {
    return res.status(401).json({
      code: "ACCESS_TOKEN_INVALID_OR_EXPIRED",
      message: "Access token is invalid or expired."
    });
  }
}
