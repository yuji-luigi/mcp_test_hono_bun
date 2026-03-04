import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { drizzle } from "drizzle-orm/node-postgres";
import { Hono } from "hono";
import { v1Routes } from "./routes/v1";
const app = new Hono();

const port = Number(process.env.PORT ?? 3000);
const foo = Bun.file(".txt"); // relative to cwd

(async () => {
  console.log(await foo.text());
})().catch((err) => {
  console.error(err);
});
const db = drizzle(process.env.DATABASE_URL, { casing: "snake_case" });

// app.use(
//   "/*",
//   cors({
//     origin: "*",
//     allowMethods: ["GET", "POST", "OPTIONS", "DELETE", "PUT", "PATCH"],
//     allowHeaders: ["Content-Type"],
//   }),
// );
app.use("*", async (c, next) => {
  if (c.req.path === "/favicon.ico") {
    return next();
  }

  console.log(`${new Date().toISOString()} ${c.req.method} ${c.req.url}`);
  await next();
});

app.route("/api/v1", v1Routes);
app.get("/", (c) => {
  return c.text("Hello Hono!");
});
// app.get("/mcp", (c) => {
//   return c.json({
//     message: "Hello Hono! MCP route",
//   });
// });

app.onError((err, c) => {
  return c.json({ error: err.message }, 500);
});

export default {
  port,
  fetch: app.fetch,
};

const NWS_API_BASE = "https://api.weather.gov";
const USER_AGENT = "weather-app/1.0";

// Create server instance
const server = new McpServer({
  name: "weather",
  version: "1.0.0",
});
