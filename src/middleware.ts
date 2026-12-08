import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_INTERNAL_TOKEN_HEADER,
  assertSessionSecretConfigured,
  getSessionCookieOptions,
  signSessionId,
  verifySessionToken,
} from "@/lib/session";

export async function middleware(request: NextRequest) {
  assertSessionSecretConfigured();

  const requestHeaders = new Headers(request.headers);
  // Strip any client-supplied internal header to prevent spoofing
  requestHeaders.delete(SESSION_INTERNAL_TOKEN_HEADER);

  const existingToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const verifiedSessionId = await verifySessionToken(existingToken);

  if (verifiedSessionId && existingToken) {
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  const newSessionId = globalThis.crypto.randomUUID().toLowerCase();
  const signedToken = await signSessionId(newSessionId);
  requestHeaders.set(SESSION_INTERNAL_TOKEN_HEADER, signedToken);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.cookies.set(
    SESSION_COOKIE_NAME,
    signedToken,
    getSessionCookieOptions(request)
  );

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|opengraph-image|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2|ico)$).*)",
  ],
};