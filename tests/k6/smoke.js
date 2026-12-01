import http from "k6/http";
import { check, group, sleep } from "k6";

const BASE_URL = __ENV.K6_BASE_URL || "http://127.0.0.1:3000";

export const options = {
  vus: 2,
  duration: "10s",
  thresholds: {
    http_req_failed: ["rate==0"],
    checks: ["rate==1"],
    http_req_duration: ["p(95)<500"],
  },
};

function resetEnvironment() {
  const res = http.post(
    `${BASE_URL}/api/reset`,
    JSON.stringify({ resetChaos: true }),
    {
      headers: { "Content-Type": "application/json" },
      tags: { endpoint: "reset" },
    },
  );

  check(res, {
    "reset status is 200": (r) => r.status === 200,
    "reset disables chaos": (r) => r.json("chaos.enabled") === false,
  });
}

export function setup() {
  resetEnvironment();
}

export default function () {
  group("Health & Account Read", () => {
    const healthRes = http.get(`${BASE_URL}/api/health`, {
      tags: { endpoint: "health" },
    });
    check(healthRes, {
      "health status is 200": (r) => r.status === 200,
      "health payload ok": (r) => r.json("status") === "ok",
      "chaos is disabled": (r) => r.json("chaosEnabled") === false,
    });

    const accountRes = http.get(`${BASE_URL}/api/account`, {
      tags: { endpoint: "account" },
    });
    check(accountRes, {
      "account status is 200": (r) => r.status === 200,
      "account holder is Perseu B.": (r) =>
        r.json("account.fullName") === "Perseu B.",
    });

    const statementRes = http.get(
      `${BASE_URL}/api/statement?status=COMPLETED`,
      {
        tags: { endpoint: "statement" },
      },
    );
    check(statementRes, {
      "statement status is 200": (r) => r.status === 200,
      "statement returns entries array": (r) =>
        Array.isArray(r.json("entries")),
    });
  });

  group("Pix Transfer Write ($0.01)", () => {
    const idempotencyKey = `k6_smoke_${__VU}_${__ITER}_${Date.now()}`;
    const payload = JSON.stringify({
      keyType: "EMAIL",
      pixKey: "kinetic@sandbox.greias.test",
      recipientName: "Kinetic Sandbox Merchant",
      amountInput: "0.01",
      memo: "k6 smoke pix",
    });

    const pixRes = http.post(`${BASE_URL}/api/transfers/pix`, payload, {
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      tags: { endpoint: "pix_transfer" },
    });

    check(pixRes, {
      "pix transfer status is 201": (r) => r.status === 201,
      "pix receipt rail is PIX": (r) => r.json("receipt.rail") === "PIX",
    });
  });

  sleep(0.5);
}

export function teardown() {
  resetEnvironment();
}