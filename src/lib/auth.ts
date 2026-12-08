import { cookies } from "next/headers";
import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "tripsplit_session";

/**
 * Generates a cryptographically random 48-character hex session token
 * for browser-level trip member identity.
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

/**
 * Reads the current browser session token if present and valid,
 * or generates a new token for first-time visitors.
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

/**
 * Returns the active session token from cookies, or null if unauthenticated.
 */
export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

/**
 * Returns hardened HTTP-only cookie attributes for session persistence.
 */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 60, // 60 days
  };
}