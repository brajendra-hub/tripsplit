import { NextResponse } from "next/server";
import {
  getDemoActorOverride,
  getOrCreateSessionToken,
  getSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { resolveCurrentMember, type MemberView } from "@/lib/tripService";

export function jsonOk<T>(data: T, status: number = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function jsonError(
  error: string,
  message: string,
  status: number = 400,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json({ error, message, ...extra }, { status });
}

export async function requireTripMember(tripId: string): Promise<
  | { member: MemberView; sessionToken: string | null; errorResponse?: never }
  | { member?: never; sessionToken?: never; errorResponse: NextResponse }
> {
  const sessionToken = await getSessionToken();
  const demoActor = await getDemoActorOverride(tripId);
  const member = await resolveCurrentMember(tripId, sessionToken, demoActor);
  if (!member) {
    return {
      errorResponse: jsonError(
        "UNAUTHORIZED",
        "Join this trip first to make changes.",
        401
      ),
    };
  }
  return { member, sessionToken };
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  isNew: boolean
): NextResponse {
  if (isNew) {
    res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  }
  return res;
}

export { getOrCreateSessionToken };
