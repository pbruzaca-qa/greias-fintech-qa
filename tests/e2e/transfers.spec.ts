import { expect, test } from "@playwright/test";

function parseCurrencyToCents(formatted: string): number {
  const cleaned = formatted.trim().replace(/[$,\s]/g, "");
  const isNegative = cleaned.startsWith("-");
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [whole, frac = "00"] = unsigned.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return isNegative ? -cents : cents;
}

test.describe("Instant Transfers — Pix & Wire Flows", () => {
  test.beforeEach(async ({ request }) => {
    const resetResponse = await request.post("/api/reset");
    expect(resetResponse.ok()).toBeTruthy();
  });

  test("completes a Pix transfer ($0.00 fee) with sandbox auto-fill and updates balance", async ({
    page,
  }) => {
    await page.goto("/workspace?module=transfers");

    const balanceLocator = page.getByTestId("workspace-balance");
    await expect(balanceLocator).toBeVisible();
    const initialBalanceText = await balanceLocator.innerText();
    const initialBalanceCents = parseCurrencyToCents(initialBalanceText);

    await page.getByTestId("select-pix-key-type").selectOption("EMAIL");
    await page
      .getByTestId("input-pix-key")
      .fill("kinetic@sandbox.greias.test");

    await expect(page.getByTestId("input-pix-recipient")).toHaveValue(
      "Kinetic Sandbox Merchant",
    );

    await page.getByTestId("input-pix-amount").fill("250.00");
    await page.getByTestId("input-pix-memo").fill("Playwright Pix E2E");
    await page.getByTestId("submit-pix-btn").click();

    const receipt = page.getByTestId("transfer-receipt");
    await expect(receipt).toBeVisible();
    await expect(receipt).toContainText("PIX Transfer Confirmed");
    await expect(receipt).toContainText("Kinetic Sandbox Merchant");
    await expect(receipt).toContainText("$250.00");
    await expect(receipt).toContainText("$0.00");

    const updatedBalanceText = await balanceLocator.innerText();
    const updatedBalanceCents = parseCurrencyToCents(updatedBalanceText);
    expect(updatedBalanceCents).toBe(initialBalanceCents - 25_000);

    await page.getByTestId("receipt-view-statement-btn").click();
    await expect(page).toHaveURL(/\/workspace\?module=statement$/);
  });

  test("completes a Wire transfer ($2.50 fee) and debits principal plus fee", async ({
    page,
  }) => {
    await page.goto("/workspace?module=transfers");

    const balanceLocator = page.getByTestId("workspace-balance");
    await expect(balanceLocator).toBeVisible();
    const initialBalanceCents = parseCurrencyToCents(
      await balanceLocator.innerText(),
    );

    await page.getByTestId("rail-wire-btn").click();

    await page
      .getByTestId("input-wire-beneficiary")
      .fill("Orchid Treasury Ltd.");

    const docInput = page.getByTestId("input-wire-doc");
    await docInput.fill("98765432110");
    await expect(docInput).toHaveValue("987.654.321-10");

    await page.getByTestId("input-wire-amount").fill("500.00");
    await page.getByTestId("input-wire-memo").fill("Playwright Wire E2E");
    await page.getByTestId("submit-wire-btn").click();

    const receipt = page.getByTestId("transfer-receipt");
    await expect(receipt).toBeVisible();
    await expect(receipt).toContainText("WIRE Transfer Confirmed");
    await expect(receipt).toContainText("Orchid Treasury Ltd.");
    await expect(receipt).toContainText("$500.00");
    await expect(receipt).toContainText("$2.50");
    await expect(receipt).toContainText("$502.50");

    const updatedBalanceCents = parseCurrencyToCents(
      await balanceLocator.innerText(),
    );
    expect(updatedBalanceCents).toBe(initialBalanceCents - 50_250);
  });

  test("validates zero Pix amount on client and blocks self-transfer on server", async ({
    page,
    request,
  }) => {
    const accountResponse = await request.get("/api/account");
    expect(accountResponse.ok()).toBeTruthy();
    const accountData = (await accountResponse.json()) as {
      account: { email: string };
    };

    await page.goto("/workspace?module=transfers");

    await page.getByTestId("quickfill-pix-email").click();
    await page.getByTestId("input-pix-amount").fill("0");
    await page.getByTestId("submit-pix-btn").click();

    await expect(page.getByTestId("error-pix-amount")).toHaveText(
      "Transfer amount must be greater than $0.00.",
    );

    await page.getByTestId("select-pix-key-type").selectOption("EMAIL");
    await page.getByTestId("input-pix-key").fill(accountData.account.email);
    await page.getByTestId("input-pix-recipient").fill("Perseu Self");
    await page.getByTestId("input-pix-amount").fill("100.00");
    await page.getByTestId("submit-pix-btn").click();

    const serverError = page.getByTestId("transfer-server-error");
    await expect(serverError).toBeVisible();
    await expect(serverError).toContainText(/HTTP 4\d\d/);
    await expect(page.getByTestId("transfer-receipt")).toBeHidden();
  });
});