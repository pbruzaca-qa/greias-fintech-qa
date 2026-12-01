import { type APIRequestContext, expect, test } from "@playwright/test";

async function resetChaosAndStore(request: APIRequestContext) {
  const chaosRes = await request.put("/api/chaos", {
    data: {
      enabled: false,
      latencyMs: 0,
      forceServerError: false,
      forceGatewayTimeout: false,
      forceRateLimit: false,
      bypassClientValidation: false,
      staleBalanceDesync: false,
      disableIdempotency: false,
    },
  });
  expect(chaosRes.ok()).toBeTruthy();

  const resetRes = await request.post("/api/reset");
  expect(resetRes.ok()).toBeTruthy();
}

test.describe("QA // Chaos Monkey — Fault Injection & BUG-GRE-002 Regression", () => {
  test.beforeEach(async ({ request }) => {
    await resetChaosAndStore(request);
  });

  test.afterEach(async ({ request }) => {
    await resetChaosAndStore(request);
  });

  test("opens Chaos Monkey drawer, closes with Escape, and restores focus", async ({
    page,
  }) => {
    await page.goto("/workspace");

    const chaosToggle = page.getByTestId("chaos-drawer-toggle");
    await chaosToggle.click();

    const drawer = page.getByTestId("chaos-drawer");
    await expect(drawer).toBeVisible();
    await expect(chaosToggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("chaos-drawer-close")).toBeFocused();

    await page.keyboard.press("Escape");

    await expect(drawer).toBeHidden();
    await expect(chaosToggle).toHaveAttribute("aria-expanded", "false");
    await expect(chaosToggle).toBeFocused();
  });

  test("preserves QA // Chaos Active indicator across /workspace reload during HTTP 500 outage (BUG-GRE-002)", async ({
    page,
  }) => {
    await page.goto("/workspace");
    await expect(page.getByTestId("workspace-account-holder")).toHaveText(
      "Perseu B.",
    );

    const chaosToggle = page.getByTestId("chaos-drawer-toggle");
    await chaosToggle.click();

    const force500Toggle = page.getByTestId("chaos-force-500-toggle");
    await force500Toggle.click();
    await expect(force500Toggle).toHaveAttribute("aria-checked", "true");
    await expect(force500Toggle).toContainText("ACTIVE");

    await page.keyboard.press("Escape");
    await expect(chaosToggle).toContainText("QA // Chaos Active");

    await page.reload();

    await expect(
      page.getByText(/Unable to load account snapshot/i),
    ).toBeVisible();
    await expect(chaosToggle).toContainText("QA // Chaos Active");

    await chaosToggle.click();
    await page.getByTestId("chaos-disable-all-btn").click();
    await expect(force500Toggle).toHaveAttribute("aria-checked", "false");

    await page.keyboard.press("Escape");

    await expect(chaosToggle).toContainText("QA // Chaos Monkey");
    await expect(page.getByTestId("workspace-account-holder")).toHaveText(
      "Perseu B.",
    );
  });

  test("bypasses client validation to surface server HTTP 422 on onboarding", async ({
    page,
  }) => {
    await page.goto("/open-account");

    await page.getByTestId("chaos-drawer-toggle").click();
    const bypassToggle = page.getByTestId("chaos-bypass-client-toggle");
    await bypassToggle.click();
    await expect(bypassToggle).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    await expect(page.getByTestId("chaos-bypass-warning")).toBeVisible();

    await page.getByTestId("input-full-name").fill("A");
    await page.getByTestId("input-document-id").fill("11111111111");
    await page.getByTestId("submit-open-account-btn").click();

    const serverError = page.getByTestId("onboarding-server-error");
    await expect(serverError).toBeVisible();
    await expect(serverError).toContainText("HTTP 422");
  });

  test("freezes header balance visually during Stale Balance UI Desync and recovers when disabled", async ({
    page,
  }) => {
    await page.goto("/workspace?module=transfers");

    const balanceLocator = page.getByTestId("workspace-balance");
    const initialBalance = await balanceLocator.innerText();

    const chaosToggle = page.getByTestId("chaos-drawer-toggle");
    await chaosToggle.click();
    const staleToggle = page.getByTestId("chaos-stale-balance-toggle");
    await staleToggle.click();
    await expect(staleToggle).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    await page.getByTestId("quickfill-pix-email").click();
    await page.getByTestId("input-pix-amount").fill("100.00");
    await page.getByTestId("submit-pix-btn").click();

    const receipt = page.getByTestId("transfer-receipt");
    await expect(receipt).toBeVisible();
    await expect(receipt).toContainText("PIX Transfer Confirmed");

    await expect(balanceLocator).toHaveText(initialBalance);

    await chaosToggle.click();
    await page.getByTestId("chaos-disable-all-btn").click();
    await page.keyboard.press("Escape");

    await expect(balanceLocator).not.toHaveText(initialBalance);
  });
});