import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { executeCardPurchase } from "@/lib/store";
import { validateCardPurchaseInput } from "@/lib/validation";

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

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return attachSessionCookie(
        NextResponse.json(
          {
            error: {
              code: "INVALID_JSON",
              message: "Request body must be valid JSON.",
            },
          },
          { status: 400 }
        ),
        session,
        request
      );
    }

    const merchantName =
      typeof body.merchantName === "string" ? body.merchantName : "";
    const amountInput =
      typeof body.amountInput === "string"
        ? body.amountInput
        : typeof body.amountInput === "number"
        ? String(body.amountInput)
        : "";

    const validation = validateCardPurchaseInput({ merchantName, amountInput });
    if (!validation.valid) {
      return attachSessionCookie(
        NextResponse.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Card purchase fields failed server validation.",
              details: validation.errors,
            },
          },
          { status: 422 }
        ),
        session,
        request
      );
    }

    const idempotencyKey = request.headers.get("Idempotency-Key");
    const result = await executeCardPurchase(session.sessionId, {
      merchantName,
      amountCents: validation.parsedAmountCents,
      idempotencyKey,
    });

    if (!result.ok) {
      return attachSessionCookie(
        NextResponse.json(
          {
            error: {
              code: result.code,
              message: result.message,
              snapshot: result.snapshot,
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
        status: result.data.idempotentReplay ? 200 : 201,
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