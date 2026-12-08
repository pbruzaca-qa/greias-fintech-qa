import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { getStatementEntries } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await resolveSession(request);
    const chaosResponse = await applyChaosMiddleware(session.sessionId, {
      allowServerError: true,
    });
    if (chaosResponse) {
      return attachSessionCookie(chaosResponse, session, request);
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") ?? "ALL";
    const status = searchParams.get("status") ?? "ALL";
    const q = searchParams.get("q") ?? "";

    const statement = await getStatementEntries(session.sessionId, {
      type,
      status,
      q,
    });

    return attachSessionCookie(
      NextResponse.json(statement, { status: 200 }),
      session,
      request
    );
  } catch (error) {
    const infraError = toInfrastructureErrorResponse(error);
    if (infraError) return infraError;
    throw error;
  }
}