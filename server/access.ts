import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { Router, type CookieOptions, type Express, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { accountEmail, appPassword, scenarioPin, type AccessStatus } from "@shared/access";
import { appAccess, appSessions, banks, expenses, expenseEntries, incomes, incomeEntries, scenarios } from "@shared/schema";
import { db } from "./db";

const derive = promisify(scrypt);
const cookieName = "uz_finans_session";
const sessionDuration = 12 * 60 * 60 * 1000;
const pinDuration = 15 * 60 * 1000;
const attemptWindow = 10 * 60 * 1000;
const registration = z.object({ email: accountEmail, password: appPassword, pin: scenarioPin });
const setupInput = registration.extend({ currentPassword: appPassword.optional() });
const login = registration.pick({ email: true, password: true });

async function protect(secret: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await derive(secret, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

async function matches(secret: string, stored: string) {
  const [salt, hex] = stored.split(":");
  const expected = Buffer.from(hex, "hex");
  const key = (await derive(secret, salt, expected.length)) as Buffer;
  return timingSafeEqual(key, expected);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function localSetup(req: Request) {
  return ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "")
    && ["localhost", "127.0.0.1", "[::1]", "::1"].includes(req.hostname)
    && !req.get("forwarded") && !req.get("x-forwarded-for");
}

function cookieOptions(req: Request): CookieOptions {
  return { httpOnly: true, sameSite: "strict", path: "/", secure: req.secure || req.get("origin")?.startsWith("https://") === true };
}

type Session = typeof appSessions.$inferSelect & { email: string };
async function getSession(req: Request) {
  const cookie = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(cookieName + "="));
  const token = cookie?.slice(cookieName.length + 1);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return;
  const [result] = await db.select({ session: appSessions, email: appAccess.email }).from(appSessions)
    .innerJoin(appAccess, eq(appSessions.ownerId, appAccess.id))
    .where(and(eq(appSessions.tokenHash, hashToken(token)), gt(appSessions.expiresAt, new Date())));
  return result?.email ? { ...result.session, email: result.email } : undefined;
}

function accessStatus(req: Request, setupRequired: boolean, session?: Session, legacyPasswordRequired = false): AccessStatus {
  const scenariosUntil = session?.scenariosUntil?.getTime() ?? 0;
  return {
    setupRequired, setupAllowed: setupRequired && localSetup(req),
    legacyPasswordRequired, email: session?.email ?? null,
    sessionUntil: session?.expiresAt.getTime() ?? null,
    scenariosUntil: scenariosUntil > Date.now() ? scenariosUntil : null,
  };
}

async function openSession(req: Request, ownerId: number, email: string) {
  const token = randomBytes(32).toString("hex");
  const previous = await getSession(req);
  const now = new Date();
  const [session] = await db.transaction(async (tx) => {
    await tx.delete(appSessions).where(lte(appSessions.expiresAt, now));
    if (previous) await tx.delete(appSessions).where(eq(appSessions.tokenHash, previous.tokenHash));
    return tx.insert(appSessions).values({
      tokenHash: hashToken(token), ownerId, expiresAt: new Date(now.getTime() + sessionDuration),
    }).returning();
  });
  return { token, session: { ...session, email } };
}

function verify(kind: "password" | "pin", secret: string, identity: { id: number } | { email: string }) {
  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(appAccess).where(
      "id" in identity ? eq(appAccess.id, identity.id) : eq(appAccess.email, identity.email),
    ).for("update");
    if (!account) return "denied" as const;
    const pin = kind === "pin";
    const now = Date.now();
    const storedWindow = pin ? account.pinWindow : account.passwordWindow;
    const inWindow = storedWindow && storedWindow.getTime() > now;
    const count = inWindow ? (pin ? account.pinFailures : account.passwordFailures) : 0;
    if (count >= 5) return "limited" as const;

    const valid = await matches(secret, pin ? account.pinHash : account.passwordHash);
    const failures = valid ? 0 : count + 1;
    const window = valid ? null : inWindow ? storedWindow : new Date(now + attemptWindow);
    await tx.update(appAccess).set(pin ? { pinFailures: failures, pinWindow: window }
      : { passwordFailures: failures, passwordWindow: window }).where(eq(appAccess.id, account.id));
    return valid ? account.id : "denied" as const;
  });
}

async function getInitialAccount() {
  const [owner] = await db.select({ id: appAccess.id }).from(appAccess).where(isNotNull(appAccess.email)).limit(1);
  if (owner) return { setupRequired: false, legacyId: undefined };
  const [legacy] = await db.select({ id: appAccess.id }).from(appAccess).where(isNull(appAccess.email)).limit(1);
  return { setupRequired: true, legacyId: legacy?.id };
}

const asyncHandler = (handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { void handler(req, res, next).catch(next); };

const requireSession = asyncHandler(async (req, res, next) => {
  const session = await getSession(req);
  if (!session) return res.status(401).json({ message: "Giriş yapın." });
  res.locals.session = session;
  next();
});

export function registerAccess(app: Express) {
  const auth = Router();
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("origin");
    if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !origin
      || origin === `http://${req.get("host")}` || origin === `https://${req.get("host")}`) return next();
    res.status(403).json({ message: "Bu istek uygulamanın adresinden gönderilmedi." });
  });

  auth.get("/status", asyncHandler(async (req, res) => {
    const { setupRequired, legacyId } = await getInitialAccount();
    res.json(accessStatus(req, setupRequired, setupRequired ? undefined : await getSession(req), legacyId !== undefined));
  }));
  auth.post("/setup", asyncHandler(async (req, res) => {
    if (!localSetup(req)) return res.status(403).json({ message: "İlk kurulumu uygulamanın çalıştığı bilgisayarda localhost üzerinden yapın." });
    const input = setupInput.safeParse(req.body);
    if (!input.success) return res.status(400).json({ message: "E-postayı, giriş şifresini ve PIN’i kontrol edin." });
    const { setupRequired, legacyId } = await getInitialAccount();
    if (!setupRequired) return res.status(409).json({ message: "Kurulum tamamlanmış. Şifrenizle giriş yapın." });
    if (legacyId !== undefined) {
      if (!input.data.currentPassword) return res.status(400).json({ message: "Önceki giriş şifrenizi girin." });
      const verified = await verify("password", input.data.currentPassword, { id: legacyId });
      if (verified === "limited") return res.status(429).json({ message: "Çok fazla deneme. Birkaç dakika sonra tekrar deneyin." });
      if (verified !== legacyId) return res.status(401).json({ message: "Önceki şifre yanlış." });
    }
    const { email, password, pin } = input.data;
    const [passwordHash, pinHash] = await Promise.all([protect(password), protect(pin)]);
    const created = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(401518, -1)`);
      const [existing] = await tx.select({ id: appAccess.id }).from(appAccess).where(isNotNull(appAccess.email)).limit(1);
      if (existing) return;
      const [account] = legacyId === undefined
        ? await tx.insert(appAccess).values({ email, passwordHash, pinHash }).returning({ id: appAccess.id })
        : await tx.update(appAccess).set({
          email, passwordHash, pinHash, passwordFailures: 0, passwordWindow: null, pinFailures: 0, pinWindow: null,
        }).where(and(eq(appAccess.id, legacyId), isNull(appAccess.email))).returning({ id: appAccess.id });
      if (!account) return;
      const ownerId = account.id;
      await tx.update(scenarios).set({ ownerId }).where(isNull(scenarios.ownerId));
      await tx.update(incomes).set({ ownerId }).where(isNull(incomes.ownerId));
      await tx.update(incomeEntries).set({ ownerId }).where(isNull(incomeEntries.ownerId));
      await tx.update(expenses).set({ ownerId }).where(isNull(expenses.ownerId));
      await tx.update(expenseEntries).set({ ownerId }).where(isNull(expenseEntries.ownerId));
      await tx.update(banks).set({ ownerId }).where(isNull(banks.ownerId));
      return account;
    });
    if (!created) return res.status(409).json({ message: "Kurulum tamamlanmış. Şifrenizle giriş yapın." });
    const { session, token } = await openSession(req, created.id, email);
    res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: sessionDuration }).json(accessStatus(req, false, session));
  }));
  auth.post("/register", asyncHandler(async (req, res) => {
    const input = registration.safeParse(req.body);
    if (!input.success) return res.status(400).json({ message: "E-postayı, giriş şifresini ve PIN’i kontrol edin." });
    if ((await getInitialAccount()).setupRequired) return res.status(409).json({ message: "Önce ilk kurulumu tamamlayın." });
    const { email, password, pin } = input.data;
    const [passwordHash, pinHash] = await Promise.all([protect(password), protect(pin)]);
    const [created] = await db.insert(appAccess).values({ email, passwordHash, pinHash }).onConflictDoNothing().returning({ id: appAccess.id });
    if (!created) return res.status(409).json({ message: "Bu e-posta ile zaten bir hesap var." });
    const { session, token } = await openSession(req, created.id, email);
    res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: sessionDuration }).json(accessStatus(req, false, session));
  }));
  auth.post("/login", asyncHandler(async (req, res) => {
    const input = login.safeParse(req.body);
    if (!input.success) return res.status(400).json({ message: "E-postayı ve giriş şifresini kontrol edin." });
    const { email, password } = input.data;
    const result = await verify("password", password, { email });
    if (result === "limited") return res.status(429).json({ message: "Çok fazla deneme. Birkaç dakika sonra tekrar deneyin." });
    if (result === "denied") return res.status(401).json({ message: "E-posta veya şifre yanlış." });
    const { session, token } = await openSession(req, result, email);
    res.cookie(cookieName, token, { ...cookieOptions(req), maxAge: sessionDuration }).json(accessStatus(req, false, session));
  }));
  auth.post("/logout", asyncHandler(async (req, res) => {
    const session = await getSession(req);
    if (session) await db.delete(appSessions).where(eq(appSessions.tokenHash, session.tokenHash));
    res.clearCookie(cookieName, cookieOptions(req)).json(accessStatus(req, false));
  }));
  auth.post("/scenarios/unlock", requireSession, asyncHandler(async (req, res) => {
    const input = scenarioPin.safeParse(req.body?.pin);
    if (!input.success) return res.status(400).json({ message: "Senaryo PIN’i 4–6 rakam olmalı." });
    const session = res.locals.session as Session;
    const result = await verify("pin", input.data, { id: session.ownerId });
    if (result === "limited") return res.status(429).json({ message: "Çok fazla deneme. Birkaç dakika sonra tekrar deneyin." });
    if (result === "denied") return res.status(403).json({ message: "PIN yanlış." });
    const [updated] = await db.update(appSessions).set({
      scenariosUntil: new Date(Math.min(Date.now() + pinDuration, session.expiresAt.getTime())),
    }).where(eq(appSessions.tokenHash, session.tokenHash)).returning();
    if (!updated) return res.status(401).json({ message: "Giriş yapın." });
    res.json(accessStatus(req, false, { ...updated, email: session.email }));
  }));
  auth.post("/scenarios/lock", requireSession, asyncHandler(async (req, res) => {
    const session = res.locals.session as Session;
    const [updated] = await db.update(appSessions).set({ scenariosUntil: null })
      .where(eq(appSessions.tokenHash, session.tokenHash)).returning();
    res.json(accessStatus(req, false, updated ? { ...updated, email: session.email } : undefined));
  }));

  app.use("/api/auth", auth);
  app.use("/api", requireSession);
  app.use("/api/scenarios", (_req, res, next) => {
    const session = res.locals.session as Session;
    if (session.scenariosUntil && session.scenariosUntil.getTime() > Date.now()) return next();
    res.status(403).json({ message: "Senaryolar için PIN girin." });
  });
}
