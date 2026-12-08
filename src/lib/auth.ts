import { cookies } from "next/headers";
import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "tripsplit_session";
export const DEMO_ACTOR_COOKIE_PREFIX = "tripsplit_demo_actor_";

/**
 * Generates an unguessable session token for browser-level member identity.
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

/**
 * Reads the current browser session token if present, or generates a new one.
 */
export async function getOrCreateSessionToken(): Promise<{
  token: string;
  isNew: boolean;
}> {
  const store = await cookies();
  const existing = store.get(SESSION_COOKIE_NAME)?.value;
  if (existing && existing.length >= 16) {
    return { token: existing, isNew: false };
  }
  return { token: generateSessionToken(), isNew: true };
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function getDemoActorOverride(tripId: string): Promise<string | null> {
  const store = await cookies();
  return store.get(`${DEMO_ACTOR_COOKIE_PREFIX}${tripId}`)?.value ?? null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 60, // 60 days
  };
}
