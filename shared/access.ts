import { z } from "zod";

export const appPassword = z.string().min(8).max(128);
export const accountEmail = z.string().trim().email().max(254).toLowerCase();
export const scenarioPin = z.string().regex(/^\d{4,6}$/);

export interface AccessStatus {
  setupRequired: boolean;
  setupAllowed: boolean;
  legacyPasswordRequired: boolean;
  email: string | null;
  sessionUntil: number | null;
  scenariosUntil: number | null;
}
