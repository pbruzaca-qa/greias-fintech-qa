import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { setCardInvoiceLimit } from "@/lib/store";
import { validateInvoiceLimitInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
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

    const limitInput =
      typeof body.invoiceLimitInput === "string"
        ? body.invoiceLimitInput
        : typeof body.invoiceLimitInput === "number"
        ? String(body.invoiceLimitInput)
        : "";

    const validation = validateInvoiceLimitInput(limitInput);
    if (!validation.valid) {
      return attachSessionCookie(
        NextResponse.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Invoice limit failed server validation.",
              details: validation.errors,
            },
          },
          { status: 422 }
        ),
        session,
        request
      );
    }

    const snapshot = await setCardInvoiceLimit(
      session.sessionId,
      validation.parsedLimitCents
    );
    return attachSessionCookie(
      NextResponse.json({ snapshot }, { status: 200 }),
      session,
      request
    );
  } catch (error) {
    const infraError = toInfrastructureErrorResponse(error);
    if (infraError) return infraError;
    throw error;
  }
}