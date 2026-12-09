import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";
import { getDatabaseUrl } from "../server/env";

async function startLocalPostgres() {
  const installation = resolve(".local", "postgres");
  const data = join(installation, "data");
  const control = join(installation, "native", "bin", "pg_ctl.exe");
  if (process.platform !== "win32" || !existsSync(control) || !existsSync(join(data, "PG_VERSION"))) return;

  const connectionString = getDatabaseUrl();
  const url = new URL(connectionString);
  if (url.hostname !== "127.0.0.1" || url.port !== "55485" || url.pathname !== "/fintracker") return;

  const status = spawnSync(control, ["status", "-D", data], { windowsHide: true, stdio: "ignore" });
  if (status.error || status.status === null) throw new Error("Yerel PostgreSQL durumu kontrol edilemedi.");
  if (status.status !== 0) {
    console.log("Yerel PostgreSQL başlatılıyor…");
    const start = spawnSync(control, [
      "start", "-D", data, "-l", join(installation, "postgres.log"),
      "-o", "-h 127.0.0.1 -p 55485", "-w", "-t", "60",
    ], { windowsHide: true, stdio: "inherit" });
    if (start.error) throw new Error("Yerel PostgreSQL başlatılamadı.");
  }

  // An existing process can still be replaying its log after a restart.
  for (let attempt = 0; attempt < 30; attempt++) {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 1000 });
    try {
      await client.connect();
      return;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "ECONNREFUSED" && code !== "57P03") {
        throw new Error(`Yerel PostgreSQL bağlantısı kurulamadı (${code ?? "bağlantı hatası"}).`);
      }
      await delay(1000);
    } finally {
      await client.end();
    }
  }
  throw new Error("Yerel PostgreSQL hazır olmadı. Ayrıntılar .local/postgres/postgres.log dosyasında.");
}

startLocalPostgres().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
