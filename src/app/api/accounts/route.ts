import { NextResponse } from "next/server";
import { applyChaosMiddleware } from "@/lib/chaos";
import { attachSessionCookie, resolveSession } from "@/lib/session";
import { createDigitalAccount, getCachedIdempotentAccount } from "@/lib/store";
import { validateOnboardingInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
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

  const idempotencyKey = request.headers.get("Idempotency-Key");
  if (idempotencyKey) {
    const cached = await getCachedIdempotentAccount(
      session.sessionId,
      idempotencyKey
    );
    if (cached) {
      return attachSessionCookie(
        NextResponse.json(
          {
            ...cached,
            idempotentReplay: true,
          },
          { status: 200 }
        ),
        session,
        request
      );
    }
  }

  const validation = validateOnboardingInput({
    fullName: typeof body.fullName === "string" ? body.fullName : "",
    email: typeof body.email === "string" ? body.email : "",
    documentId: typeof body.documentId === "string" ? body.documentId : "",
    initialDepositInput:
      typeof body.initialDepositInput === "string"
        ? body.initialDepositInput
        : typeof body.initialDepositInput === "number"
        ? String(body.initialDepositInput)
        : "",
    acceptedTerms: body.acceptedTerms === true,
  });

  if (!validation.valid) {
    return attachSessionCookie(
      NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "One or more account fields failed server validation.",
            details: validation.errors,
          },
        },
        { status: 422 }
      ),
      session,
      request
    );
  }

  const snapshot = await createDigitalAccount(session.sessionId, {
    fullName: String(body.fullName),
    email: String(body.email),
    documentId: String(body.documentId),
    initialDepositCents: validation.parsedDepositCents,
    idempotencyKey,
  });

  return attachSessionCookie(
    NextResponse.json(snapshot, { status: 201 }),
    session,
    request
  );
}