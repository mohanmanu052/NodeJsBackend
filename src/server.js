import "dotenv/config";
import express from "express";
import cors from "cors";
import { initializeDatabase } from "./db.js";
import { router } from "./routes.js";

const required = ["DATABASE_URL", "JWT_ACCESS_SECRET"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if (process.env.JWT_ACCESS_SECRET.length < 32) {
  throw new Error("JWT_ACCESS_SECRET must be at least 32 characters.");
}

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "20kb" }));

app.use(router);

app.use((error, _req, res, _next) => {
  console.error("Request failed:", error.message);
  res.status(500).json({
    code: "INTERNAL_SERVER_ERROR",
    message: "An unexpected server error occurred."
  });
});

const port = Number(process.env.PORT || 3000);

await initializeDatabase();

app.listen(port, "0.0.0.0", () => {
  console.log(`Token demo API listening on port ${port}`);
});
