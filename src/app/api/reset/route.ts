import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { resetEnvironment } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await resolveSession(request);
    // Apply latency if active, but never fail /api/reset with simulated 500 so QA can always recover
    const chaosResponse = await applyChaosMiddleware(session.sessionId, {
      allowServerError: false,
    });
    if (chaosResponse) {
      return attachSessionCookie(chaosResponse, session, request);
    }

    let resetChaos = false;
    try {
      const body = (await request.json()) as { resetChaos?: boolean };
      resetChaos = body?.resetChaos === true;
    } catch {
      resetChaos = false;
    }

    const snapshot = await resetEnvironment(session.sessionId, resetChaos);
    return attachSessionCookie(
      NextResponse.json(
        {
          reset: true,
          ...snapshot,
        },
        { status: 200 }
      ),
      session,
      request
    );
  } catch (error) {
    const infraError = toInfrastructureErrorResponse(error);
    if (infraError) return infraError;
    throw error;
  }
}