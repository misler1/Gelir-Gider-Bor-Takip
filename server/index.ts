import { createServer } from "node:http";
import { createApiApp, log } from "./api-app";
import { serveStatic } from "./static";

export { log };

async function start() {
  const app = createApiApp();
  const httpServer = createServer(app);
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = Number(process.env.PORT ?? 5000);
  httpServer.listen({ port, host: "0.0.0.0" }, () => log(`Server running on port ${port}`));
}

void start();
