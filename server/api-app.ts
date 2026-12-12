import express, { type NextFunction, type Request, type Response } from "express";
import { registerAccess } from "./access";
import { registerRoutes } from "./routes";

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

export function log(message: string, source = "express") {
  console.log(`${new Date().toLocaleTimeString("en-US")} [${source}] ${message}`);
}

export function createApiApp() {
  const app = express();
  app.use(express.json({
    verify: (req, _res, buf) => { req.rawBody = buf; },
  }));
  app.use(express.urlencoded({ extended: false }));
  app.use((req, res, next) => {
    const start = Date.now();
    const path = req.path;
    if (path === "/api" || path.startsWith("/api/")) {
      res.on("finish", () => log(`${req.method} ${path} ${res.statusCode} in ${Date.now() - start}ms`));
    }
    next();
  });

  registerAccess(app);
  registerRoutes(app);
  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "API adresi bulunamadı." });
  });
  app.use((err: { status?: number; statusCode?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = status < 500 ? "İstek işlenemedi. Girilen bilgileri kontrol edin."
      : "Sunucuda bir hata oluştu. Tekrar deneyin.";
    res.status(status).json({ message });
  });
  return app;
}
