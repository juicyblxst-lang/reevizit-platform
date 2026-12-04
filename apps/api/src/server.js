import { createServer } from "node:http";
import { readConfig } from "./config.js";

const config = readConfig();

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

const server = createServer((request, response) => {
  const origin = request.headers.origin;
  if (origin && config.allowedOrigins.includes(origin)) {
    response.setHeader("access-control-allow-origin", origin);
    response.setHeader("vary", "Origin");
    response.setHeader("access-control-allow-methods", "GET, OPTIONS");
    response.setHeader("access-control-allow-headers", "content-type");
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  if (request.method === "GET" && url.pathname === "/api/v1/health") {
    sendJson(response, 200, {
      status: "ok",
      service: "reevizit-api",
      environment: config.environment,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  sendJson(response, 404, {
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested API route does not exist.",
    },
  });
});

server.listen(config.port, "0.0.0.0", () => {
  console.log(`${config.appName} listening on port ${config.port}`);
});

function shutdown(signal) {
  console.log(`${signal} received; closing API server.`);
  server.close((error) => {
    if (error) {
      console.error("API server shutdown failed.", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
