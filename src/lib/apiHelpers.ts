import { NextResponse } from "next/server";
import {
  getOrCreateSessionToken,
  getSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "./auth";
import { resolveCurrentMember, type MemberView } from "./tripService";

export { getOrCreateSessionToken };

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(
  code: string,
  message: string,
  status = 400,
  extra?: Record<string, unknown>
) {
  return NextResponse.json({ code, message, ...(extra ?? {}) }, { status });
}

export async function requireTripMember(tripId: string): Promise<
  | { member: MemberView; sessionToken: string | null; errorResponse?: never }
  | { member?: never; sessionToken?: never; errorResponse: NextResponse }
> {
  const sessionToken = await getSessionToken();
  const member = await resolveCurrentMember(tripId, sessionToken);
  if (!member) {
    return {
      errorResponse: jsonError(
        "NOT_MEMBER",
        "You must join this trip first to perform this action.",
        403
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