import { NextResponse } from "next/server";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { getActiveSnapshot } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await resolveSession(request);
  const chaosResponse = await applyChaosMiddleware(session.sessionId, {
    allowServerError: true,
  });
  if (chaosResponse) {
    return attachSessionCookie(chaosResponse, session, request);
  }

  const snapshot = await getActiveSnapshot(session.sessionId);
  return attachSessionCookie(
    NextResponse.json(snapshot, { status: 200 }),
    session,
    request
  );
}