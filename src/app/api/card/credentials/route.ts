import { NextResponse } from "next/server";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { getActiveCardCredentials } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await resolveSession(request);
  const chaosResponse = await applyChaosMiddleware(session.sessionId, {
    allowServerError: true,
  });
  if (chaosResponse) {
    return attachSessionCookie(chaosResponse, session, request);
  }

  const credentials = await getActiveCardCredentials(session.sessionId);
  return attachSessionCookie(
    NextResponse.json(credentials, { status: 200 }),
    session,
    request
  );
}