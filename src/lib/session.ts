import { NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "greias_session";
export const SESSION_INTERNAL_TOKEN_HEADER = "x-greias-session-token";
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

const DEV_TEST_SANDBOX_SECRET = "greias-qa-sandbox-local-session-secret-v1";
const MIN_PRODUCTION_SECRET_LENGTH = 32;
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const textEncoder = new TextEncoder();

let cachedSecretValue: string | null = null;
let cachedCryptoKeyPromise: Promise<CryptoKey> | null = null;

export class SessionConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionConfigurationError";
  }
}

export function getSessionSecret(): string {
  const configured = process.env.GREIAS_SESSION_SECRET?.trim();
  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction) {
    if (!configured) {
      throw new SessionConfigurationError(
        "GREIAS_SESSION_SECRET is required when NODE_ENV=production."
      );
    }
    if (configured.length < MIN_PRODUCTION_SECRET_LENGTH) {
      throw new SessionConfigurationError(
        `GREIAS_SESSION_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production.`
      );
    }
    if (configured === DEV_TEST_SANDBOX_SECRET) {
      throw new SessionConfigurationError(
        "GREIAS_SESSION_SECRET cannot use the local development fallback value in production."
      );
    }
    return configured;
  }

  // Deterministic fallback is strictly restricted to local development and test modes
  return configured || DEV_TEST_SANDBOX_SECRET;
}

export function assertSessionSecretConfigured(): void {
  void getSessionSecret();
}

async function getHmacKey(): Promise<CryptoKey> {
  const secret = getSessionSecret();
  if (cachedCryptoKeyPromise && cachedSecretValue === secret) {
    return cachedCryptoKeyPromise;
  }

  cachedSecretValue = secret;
  cachedCryptoKeyPromise = globalThis.crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  return cachedCryptoKeyPromise;
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signSessionId(sessionId: string): Promise<string> {
  const key = await getHmacKey();
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(sessionId)
  );
  return `${sessionId}.${toHex(signature)}`;
}

export async function verifySessionToken(
  token: string | null | undefined
): Promise<string | null> {
  if (!token) return null;

  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0) return null;

  const sessionId = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);

  if (!UUID_V4_REGEX.test(sessionId)) return null;
  if (!/^[0-9a-f]{64}$/i.test(providedSig)) return null;

  const key = await getHmacKey();
  const expectedBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(sessionId)
  );
  const expectedSig = toHex(expectedBuffer);

  if (!timingSafeEqualString(providedSig.toLowerCase(), expectedSig)) {
    return null;
  }

  return sessionId.toLowerCase();
}

export function parseCookieValue(
  cookieHeader: string | null,
  cookieName: string
): string | null {
  if (!cookieHeader) return null;

  const prefix = `${cookieName}=`;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const rawValue = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

export function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  if (forwardedProto) {
    return forwardedProto === "https";
  }

  return request.url.startsWith("https://");
}

export function getSessionCookieOptions(request: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isHttpsRequest(request),
    maxAge: SESSION_TTL_SECONDS,
  };
}

export interface ResolvedSession {
  sessionId: string;
  signedToken: string;
  shouldSetCookie: boolean;
}

export async function resolveSession(
  request: Request
): Promise<ResolvedSession> {
  assertSessionSecretConfigured();

  const cookieToken = parseCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME
  );
  const verifiedFromCookie = await verifySessionToken(cookieToken);
  if (verifiedFromCookie && cookieToken) {
    return {
      sessionId: verifiedFromCookie,
      signedToken: cookieToken,
      shouldSetCookie: false,
    };
  }

  const middlewareToken = request.headers.get(SESSION_INTERNAL_TOKEN_HEADER);
  const verifiedFromHeader = await verifySessionToken(middlewareToken);
  if (verifiedFromHeader && middlewareToken) {
    return {
      sessionId: verifiedFromHeader,
      signedToken: middlewareToken,
      shouldSetCookie: true,
    };
  }

  const sessionId = globalThis.crypto.randomUUID().toLowerCase();
  const signedToken = await signSessionId(sessionId);
  return {
    sessionId,
    signedToken,
    shouldSetCookie: true,
  };
}

export async function resolveExistingSessionId(
  request: Request
): Promise<string | null> {
  assertSessionSecretConfigured();

  const cookieToken = parseCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME
  );
  return verifySessionToken(cookieToken);
}

export function attachSessionCookie<T>(
  response: NextResponse<T>,
  session: ResolvedSession,
  request: Request
): NextResponse<T> {
  if (session.shouldSetCookie) {
    response.cookies.set(
      SESSION_COOKIE_NAME,
      session.signedToken,
      getSessionCookieOptions(request)
    );
  }
  return response;
}