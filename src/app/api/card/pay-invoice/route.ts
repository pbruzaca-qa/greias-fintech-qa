import { NextResponse } from "next/server";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { payCurrentCardInvoice } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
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
}