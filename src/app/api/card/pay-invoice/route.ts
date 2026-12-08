import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { payCurrentCardInvoice } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await resolveSession(request);
    const chaosResponse = await applyChaosMiddleware(session.sessionId, {
      allowServerError: true,
    });
    if (chaosResponse) {
      return attachSessionCookie(chaosResponse, session, request);
    }

    const idempotencyKey = request.headers.get("Idempotency-Key");
    const result = await payCurrentCardInvoice(session.sessionId, {
      idempotencyKey,
    });

    if (!result.ok) {
      return attachSessionCookie(
        NextResponse.json(
          {
            error: {
              code: result.code,
              message: result.message,
            },
          },
          { status: result.status }
        ),
        session,
        request
      );
    }

    return attachSessionCookie(
      NextResponse.json(result.data, {
        status: 200,
      }),
      session,
      request
    );
  } catch (error) {
    const infraError = toInfrastructureErrorResponse(error);
    if (infraError) return infraError;
    throw error;
  }
}