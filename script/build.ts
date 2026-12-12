import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { createHash } from "node:crypto";
import { cp, mkdir, readdir, rm, readFile, writeFile } from "fs/promises";
import { join, relative } from "node:path";

// server deps to bundle to reduce openat(2) syscalls
// which helps cold start times
const allowlist = [
  "@google/generative-ai",
  "axios",
  "connect-pg-simple",
  "cors",
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
  "express",
  "express-rate-limit",
  "express-session",
  "jsonwebtoken",
  "memorystore",
  "multer",
  "nanoid",
  "nodemailer",
  "openai",
  "passport",
  "passport-local",
  "pg",
  "stripe",
  "uuid",
  "ws",
  "xlsx",
  "zod",
  "zod-validation-error",
];

async function buildAll() {
  const vercelBuild = process.argv.includes("--vercel");
  if (!vercelBuild) await rm("dist", { recursive: true, force: true });

  console.log("building client...");
  await viteBuild();
  await buildServiceWorker();

  if (vercelBuild) {
    await buildVercel();
    return;
  }

  console.log("building server...");
  const pkg = JSON.parse(await readFile("package.json", "utf-8"));
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = allDeps.filter((dep) => !allowlist.includes(dep));

  await esbuild({
    entryPoints: ["server/index.ts"],
    platform: "node",
    bundle: true,
    format: "cjs",
    outfile: "dist/index.cjs",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    minify: true,
    external: externals,
    logLevel: "info",
  });
}

async function buildServiceWorker() {
  const files = await readdir("dist/public", { recursive: true, withFileTypes: true });
  const assets = files.filter((file) => file.isFile() && !file.name.endsWith(".map"))
    .map((file) => relative("dist/public", join(file.parentPath, file.name))).sort();
  const worker = await readFile("client/sw.js", "utf8");
  const version = createHash("sha256").update(worker);
  for (const asset of assets) {
    version.update(asset).update(await readFile(join("dist/public", asset)));
  }
  const publicPaths = assets.map((asset) => "/" + asset.replaceAll("\\", "/"));
  await writeFile("dist/public/sw.js", [
    `const BUILD_VERSION = ${JSON.stringify(version.digest("hex").slice(0, 16))};`,
    `const BUILD_ASSETS = ${JSON.stringify(publicPaths)};`,
    worker,
  ].join("\n"));
}

async function buildVercel() {
  const output = ".vercel/output";
  const handler = join(output, "functions", "api.func");
  await rm(output, { recursive: true, force: true });
  await mkdir(handler, { recursive: true });
  await cp("dist/public", join(output, "static"), { recursive: true });
  await esbuild({
    entryPoints: ["server/vercel.ts"],
    platform: "node",
    target: "node22",
    bundle: true,
    format: "cjs",
    outfile: join(handler, "index.cjs"),
    footer: { js: "module.exports = module.exports.default;" },
    minify: true,
    logLevel: "info",
  });
  await writeFile(join(handler, ".vc-config.json"), JSON.stringify({
    runtime: "nodejs22.x", handler: "index.cjs", launcherType: "Nodejs",
  }));
  await writeFile(join(output, "config.json"), JSON.stringify({
    version: 3,
    routes: [
      { src: "/api(?:/.*)?", dest: "/api" },
      { src: "/sw\\.js", headers: { "Cache-Control": "no-cache" }, continue: true },
      { handle: "filesystem" },
      { src: "/(?:[^/]+/)*[^./]*", dest: "/index.html" },
    ],
  }));
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
