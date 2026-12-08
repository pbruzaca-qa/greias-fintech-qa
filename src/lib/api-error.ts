import { NextResponse } from "next/server";
import { SessionConfigurationError } from "./session";
import {
  SessionLockTimeoutError,
  SessionStorageUnavailableError,
} from "./session-store";

export function toInfrastructureErrorResponse(
  error: unknown
): NextResponse | null {
  if (error instanceof SessionConfigurationError) {
    return NextResponse.json(
      {
        error: {
          code: "SESSION_CONFIGURATION_ERROR",
          message:
            "Session signing secret is not configured for production environment.",
        },
      },
      { status: 500 }
    );
  }

  if (error instanceof SessionStorageUnavailableError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      {
        status: error.status,
        headers: { "Retry-After": "2" },
      }
    );
  }

  if (error instanceof SessionLockTimeoutError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      {
        status: error.status,
        headers: { "Retry-After": "1" },
      }
    );
  }

  return null;
}