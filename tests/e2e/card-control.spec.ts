import { expect, test } from "@playwright/test";

function parseCurrencyToCents(formatted: string): number {
  const cleaned = formatted.trim().replace(/[$,\s]/g, "");
  const isNegative = cleaned.startsWith("-");
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [whole, frac = "00"] = unsigned.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return isNegative ? -cents : cents;
}

test.describe("Smart Card Control — Credentials, Freeze, Limits & Purchases", () => {
  test.beforeEach(async ({ request }) => {
    const resetResponse = await request.post("/api/reset");
    expect(resetResponse.ok()).toBeTruthy();
  });

  test("reveals and hides PAN and CVV on demand without duplicating mask (BUG-GRE-003)", async ({
    page,
  }) => {
    await page.goto("/workspace?module=card");

    const panDisplay = page.getByTestId("card-pan-display");
    const cvvDisplay = page.getByTestId("card-cvv-display");
    const credentialsBox = page.getByTestId("revealed-credentials-box");
    const revealBtn = page.getByTestId("toggle-reveal-credentials-btn");

    await expect(panDisplay).toHaveText(/^•••• •••• •••• \d{4}$/);
    await expect(cvvDisplay).toHaveText("CVV •••");
    await expect(credentialsBox).toBeHidden();

    await revealBtn.click();

    await expect(credentialsBox).toBeVisible();
    await expect(panDisplay).toHaveText(/^\d{4} \d{4} \d{4} \d{4}$/);
    await expect(cvvDisplay).toHaveText(/^CVV \d{3,4}$/);
    await expect(revealBtn).toContainText("Hide Credentials");

    await revealBtn.click();

    await expect(credentialsBox).toBeHidden();
    await expect(panDisplay).toHaveText(/^•••• •••• •••• \d{4}$/);
    await expect(cvvDisplay).toHaveText("CVV •••");
    await expect(revealBtn).toContainText("Reveal Credentials");
  });

  test("freezes card, records DECLINED purchase in Live Statement, and unfreezes", async ({
    page,
  }) => {
    await page.goto("/workspace?module=card");

    const statusBadge = page.getByTestId("card-status-badge");
    const freezeBtn = page.getByTestId("toggle-freeze-card-btn");

    await expect(statusBadge).toHaveText("STATUS: ACTIVE");

    await freezeBtn.click();

    await expect(statusBadge).toHaveText("STATUS: FROZEN");
    await expect(page.getByTestId("card-frozen-overlay")).toBeVisible();

    await page.getByTestId("input-card-merchant").fill("Frozen Test Store");
    await page.getByTestId("input-card-amount").fill("25.00");
    await page.getByTestId("submit-card-purchase-btn").click();

    const purchaseNotice = page.getByTestId("card-purchase-notice");
    await expect(purchaseNotice).toBeVisible();
    await expect(purchaseNotice).toContainText(/HTTP 4\d\d/);

    await page
      .getByRole("button", { name: /Inspect attempts in Live Statement/i })
      .click();
    await expect(page).toHaveURL(/\/workspace\?module=statement$/);

    const statementTable = page.getByTestId("live-statement-table");
    await expect(statementTable).toBeVisible();
    await expect(statementTable).toContainText("Frozen Test Store");
    await expect(statementTable).toContainText("DECLINED");

    await page.getByTestId("tab-card").click();
    await freezeBtn.click();

    await expect(statusBadge).toHaveText("STATUS: ACTIVE");
    await expect(page.getByTestId("card-frozen-overlay")).toBeHidden();
  });

  test("validates and updates invoice limit, approves purchase, and pays invoice from balance", async ({
    page,
  }) => {
    await page.goto("/workspace?module=card");

    const limitInput = page.getByTestId("input-invoice-limit");
    const saveLimitBtn = page.getByTestId("save-invoice-limit-btn");

    await limitInput.fill("99.99");
    await saveLimitBtn.click();
    await expect(page.getByTestId("error-invoice-limit")).toHaveText(
      "Invoice limit cannot be lower than $100.00.",
    );

    await limitInput.fill("6000.00");
    await saveLimitBtn.click();
    await expect(page.getByTestId("success-invoice-limit")).toHaveText(
      "Invoice limit updated to $6,000.00.",
    );
    await expect(page.getByTestId("card-invoice-limit")).toHaveText(
      "$6,000.00",
    );

    const invoiceBeforePurchaseCents = parseCurrencyToCents(
      await page.getByTestId("card-current-invoice").innerText(),
    );

    await page.getByTestId("preset-purchase-small").click();
    await page.getByTestId("submit-card-purchase-btn").click();

    const purchaseNotice = page.getByTestId("card-purchase-notice");
    await expect(purchaseNotice).toBeVisible();
    await expect(purchaseNotice).toContainText(
      "Approved $18.50 at Obsidian Coffee Lab",
    );

    const invoiceBeforePayCents = parseCurrencyToCents(
      await page.getByTestId("card-current-invoice").innerText(),
    );
    expect(invoiceBeforePayCents).toBe(invoiceBeforePurchaseCents + 1_850);

    const balanceBeforePayCents = parseCurrencyToCents(
      await page.getByTestId("workspace-balance").innerText(),
    );

    await page.getByTestId("pay-invoice-btn").click();

    await expect(purchaseNotice).toContainText("Invoice paid");
    await expect(purchaseNotice).toContainText(
      "Available card credit restored.",
    );
    await expect(page.getByTestId("card-current-invoice")).toHaveText("$0.00");
    await expect(page.getByTestId("pay-invoice-btn")).toBeDisabled();

    const balanceAfterPayCents = parseCurrencyToCents(
      await page.getByTestId("workspace-balance").innerText(),
    );
    expect(balanceAfterPayCents).toBe(
      balanceBeforePayCents - invoiceBeforePayCents,
    );
  });
});