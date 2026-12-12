import type { IncomingMessage, ServerResponse } from "node:http";

let app: ReturnType<typeof createApplication> | undefined;

function createApplication() {
  return import("./api-app").then(({ createApiApp }) => createApiApp());
}

export default async function handleApi(req: IncomingMessage, res: ServerResponse) {
  if (!process.env.DATABASE_URL) {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ message: "Veritabanı bağlantısı henüz yapılandırılmamış." }));
    return;
  }

  const application = await (app ??= createApplication());
  application(req, res);
}
