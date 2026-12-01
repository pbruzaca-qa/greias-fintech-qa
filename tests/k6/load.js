import http from "k6/http";
import { check, group, sleep } from "k6";

const BASE_URL = __ENV.K6_BASE_URL || "http://127.0.0.1:3000";

export const options = {
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  scenarios: {
    read_heavy_baseline: {
      executor: "ramping-vus",
      exec: "readHeavyFlow",
      startTime: "0s",
      stages: [
        { duration: "5s", target: 10 },
        { duration: "15s", target: 10 },
        { duration: "5s", target: 0 },
      ],
      gracefulRampDown: "5s",
    },
    pix_write_concurrency: {
      executor: "ramping-vus",
      exec: "pixWriteFlow",
      startTime: "5s",
      stages: [
        { duration: "5s", target: 5 },
        { duration: "10s", target: 5 },
        { duration: "5s", target: 0 },
      ],
      gracefulRampDown: "5s",
    },
    post_write_burst: {
      executor: "constant-vus",
      exec: "postWriteBurstFlow",
      startTime: "26s",
      vus: 20,
      duration: "5s",
      gracefulStop: "5s",
    },
  },
  thresholds: {
    http_req_failed: ["rate==0"],
    checks: ["rate==1"],
    http_req_duration: ["p(95)<300", "p(99)<600"],
    "http_req_duration{endpoint:health}": ["p(95)<150"],
    "http_req_duration{endpoint:account}": ["p(95)<250"],
    "http_req_duration{endpoint:statement}": ["p(95)<350"],
    "http_req_duration{endpoint:pix_transfer}": ["p(95)<350"],
    "http_req_duration{endpoint:pix_replay}": ["p(95)<250"],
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

export function readHeavyFlow() {
  group("Read Baseline", () => {
    const healthRes = http.get(`${BASE_URL}/api/health`, {
      tags: { endpoint: "health", scenario_group: "read_heavy" },
    });
    check(healthRes, {
      "health status is 200": (r) => r.status === 200,
      "health status ok": (r) => r.json("status") === "ok",
    });

    const accountRes = http.get(`${BASE_URL}/api/account`, {
      tags: { endpoint: "account", scenario_group: "read_heavy" },
    });
    check(accountRes, {
      "account status is 200": (r) => r.status === 200,
      "account has valid balance": (r) =>
        typeof r.json("account.balanceCents") === "number",
    });

    const filteredRes = http.get(
      `${BASE_URL}/api/statement?type=PIX_OUT&status=COMPLETED`,
      {
        tags: { endpoint: "statement", scenario_group: "read_heavy" },
      },
    );
    check(filteredRes, {
      "filtered statement status is 200": (r) => r.status === 200,
      "filtered statement has entries": (r) =>
        Array.isArray(r.json("entries")) && r.json("entries").length >= 1,
    });

    const searchRes = http.get(`${BASE_URL}/api/statement?q=Sandbox`, {
      tags: { endpoint: "statement", scenario_group: "read_heavy" },
    });
    check(searchRes, {
      "search statement status is 200": (r) => r.status === 200,
      "search statement finds Sandbox": (r) =>
        Array.isArray(r.json("entries")) && r.json("entries").length >= 1,
    });
  });

  sleep(0.3);
}

export function pixWriteFlow() {
  const idempotencyKey = `k6_load_${__VU}_${__ITER}_${Date.now()}`;
  const payload = JSON.stringify({
    keyType: "EMAIL",
    pixKey: "kinetic@sandbox.greias.test",
    recipientName: "Kinetic Sandbox Merchant",
    amountInput: "0.01",
    memo: "k6 load pix",
  });

  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": idempotencyKey,
  };

  const res = http.post(`${BASE_URL}/api/transfers/pix`, payload, {
    headers,
    tags: { endpoint: "pix_transfer", scenario_group: "pix_write" },
  });

  const createdOk = check(res, {
    "pix write status is 201": (r) => r.status === 201,
    "pix write rail is PIX": (r) => r.json("receipt.rail") === "PIX",
    "pix write is not replay": (r) => r.json("idempotentReplay") !== true,
  });

  if (createdOk && __ITER % 3 === 0) {
    const firstTxId = res.json("receipt.transactionId");
    const replayRes = http.post(`${BASE_URL}/api/transfers/pix`, payload, {
      headers,
      tags: { endpoint: "pix_replay", scenario_group: "pix_write" },
    });

    check(replayRes, {
      "pix replay status is 200": (r) => r.status === 200,
      "pix replay flag is true": (r) => r.json("idempotentReplay") === true,
      "pix replay returns same txId": (r) =>
        r.json("receipt.transactionId") === firstTxId,
    });
  }

  sleep(0.25);
}

export function postWriteBurstFlow() {
  const accountRes = http.get(`${BASE_URL}/api/account`, {
    tags: { endpoint: "account", scenario_group: "post_write_burst" },
  });
  check(accountRes, {
    "burst account status is 200": (r) => r.status === 200,
  });

  const statementRes = http.get(`${BASE_URL}/api/statement`, {
    tags: { endpoint: "statement", scenario_group: "post_write_burst" },
  });
  check(statementRes, {
    "burst statement status is 200": (r) => r.status === 200,
    "burst statement ledger grew": (r) => r.json("totalCount") >= 3,
  });

  sleep(0.2);
}

export function teardown() {
  resetEnvironment();
}
