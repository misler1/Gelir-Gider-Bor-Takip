import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { registerAccess } from "./access";

const app = express();
const httpServer = createServer(app);

/* -------------------- TYPES -------------------- */
declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

/* -------------------- MIDDLEWARES -------------------- */
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

/* -------------------- LOGGER -------------------- */
export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

/* -------------------- REQUEST LOG -------------------- */
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

/* -------------------- SERVER BOOTSTRAP -------------------- */
(async () => {
  registerAccess(app);
  await registerRoutes(httpServer, app);

  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "API adresi bulunamadı." });
  });

  /* -------- ERROR HANDLER -------- */
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = status < 500 ? "İstek işlenemedi. Girilen bilgileri kontrol edin."
      : "Sunucuda bir hata oluştu. Tekrar deneyin.";
    res.status(status).json({ message });
  });

  /* -------- VITE / STATIC -------- */
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = Number(process.env.PORT ?? 5000);

  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
    },
    () => {
      log(`Server running on port ${port}`);
    },
  );
})();
