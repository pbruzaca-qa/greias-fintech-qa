import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { executePixTransfer } from "@/lib/store";
import { PixKeyType } from "@/lib/types";
import { validatePixTransferInput } from "@/lib/validation";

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

    const keyType = (
      typeof body.keyType === "string" ? body.keyType : "EMAIL"
    ) as PixKeyType;
    const pixKey = typeof body.pixKey === "string" ? body.pixKey : "";
    const recipientName =
      typeof body.recipientName === "string" ? body.recipientName : "";
    const amountInput =
      typeof body.amountInput === "string"
        ? body.amountInput
        : typeof body.amountInput === "number"
        ? String(body.amountInput)
        : "";
    const memo = typeof body.memo === "string" ? body.memo : undefined;

    const validation = validatePixTransferInput({
      keyType,
      pixKey,
      recipientName,
      amountInput,
      memo,
    });

    if (!validation.valid) {
      return attachSessionCookie(
        NextResponse.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "One or more Pix transfer fields failed server validation.",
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
    const result = await executePixTransfer(session.sessionId, {
      keyType,
      pixKey,
      recipientName,
      amountCents: validation.parsedAmountCents,
      memo,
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