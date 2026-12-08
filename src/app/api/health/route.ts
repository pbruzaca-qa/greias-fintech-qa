import { NextResponse } from "next/server";
import { toInfrastructureErrorResponse } from "@/lib/api-error";
import { resolveExistingSessionId } from "@/lib/session";
import {
  getExistingSessionHealth,
  getReadOnlyBaselineHealth,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sessionId = await resolveExistingSessionId(request);
    const healthState = sessionId
      ? await getExistingSessionHealth(sessionId)
      : getReadOnlyBaselineHealth();

    return NextResponse.json(
      {
        service: "greias-fintech-qa",
        status: "ok",
        educationalEnvironment: true,
        activeAccountHolder: healthState.activeAccountHolder,
        chaosEnabled: healthState.chaosEnabled,
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    const infraError = toInfrastructureErrorResponse(error);
    if (infraError) return infraError;
    throw error;
  }
}