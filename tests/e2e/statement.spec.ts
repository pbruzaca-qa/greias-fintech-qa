import { expect, test } from "@playwright/test";

test.describe("Live Statement — Filters, Inspector Modal & Exports", () => {
  test.beforeEach(async ({ request }) => {
    const resetResponse = await request.post("/api/reset");
    expect(resetResponse.ok()).toBeTruthy();
  });

  test("filters ledger by status, type, and search query, and resets empty state", async ({
    page,
    request,
  }) => {
    const pixRes = await request.post("/api/transfers/pix", {
      headers: { "Idempotency-Key": "e2e_stmt_pix_01" },
      data: {
        keyType: "EMAIL",
        pixKey: "kinetic@sandbox.greias.test",
        recipientName: "Kinetic Sandbox Merchant",
        amountInput: "120.00",
        memo: "Statement Audit Pix",
      },
    });
    expect(pixRes.ok()).toBeTruthy();
    const pixPayload = (await pixRes.json()) as {
      receipt: { transactionId: string };
    };

    const freezeRes = await request.patch("/api/card/status", {
      data: { status: "FROZEN" },
    });
    expect(freezeRes.ok()).toBeTruthy();

    const declinedRes = await request.post("/api/card/purchase", {
      headers: { "Idempotency-Key": "e2e_stmt_buy_01" },
      data: {
        merchantName: "Declined Store QA",
        amountInput: "45.00",
      },
    });
    expect(declinedRes.status()).toBe(422);

    await page.goto("/workspace?module=statement");

    const table = page.getByTestId("live-statement-table");
    await expect(table).toBeVisible();

    await page.getByTestId("statement-filter-status").selectOption("DECLINED");
    await expect(table).toContainText("Declined Store QA");
    await expect(table).not.toContainText("Kinetic Sandbox Merchant");

    await page.getByTestId("statement-clear-filters-btn").click();
    await expect(page.getByTestId("statement-filter-status")).toHaveValue("ALL");
    await expect(table).toContainText("Kinetic Sandbox Merchant");

    await page.getByTestId("statement-filter-type").selectOption("PIX_OUT");
    await page
      .getByTestId("statement-search-input")
      .fill(pixPayload.receipt.transactionId);

    await expect(
      page.getByTestId(`statement-row-${pixPayload.receipt.transactionId}`),
    ).toBeVisible();
    await expect(page.getByTestId("statement-count-badge")).toContainText(
      /^Showing 1 of \d+$/,
    );

    await page.getByTestId("statement-search-input").fill("ZZZ-NO-MATCH-999");
    await expect(page.getByTestId("statement-empty-state")).toHaveText(
      "No transactions match your current filters.",
    );

    await page.getByRole("button", { name: "Reset filters" }).click();
    await expect(table).toBeVisible();
  });

  test("opens transaction inspector modal with raw JSON, closes with Escape, and restores focus", async ({
    page,
    request,
  }) => {
    const pixRes = await request.post("/api/transfers/pix", {
      headers: { "Idempotency-Key": "e2e_stmt_inspect_01" },
      data: {
        keyType: "EMAIL",
        pixKey: "kinetic@sandbox.greias.test",
        recipientName: "Kinetic Sandbox Merchant",
        amountInput: "75.00",
        memo: "Inspector Modal Audit",
      },
    });
    expect(pixRes.ok()).toBeTruthy();
    const pixPayload = (await pixRes.json()) as {
      receipt: { transactionId: string };
    };

    await page.goto("/workspace?module=statement");

    const inspectBtn = page.getByTestId(
      `inspect-tx-${pixPayload.receipt.transactionId}`,
    );
    await expect(inspectBtn).toBeVisible();
    await inspectBtn.click();

    const modal = page.getByTestId("tx-inspector-modal");
    await expect(modal).toBeVisible();
    await expect(page.getByTestId("tx-inspector-close")).toBeFocused();
    await expect(modal).toContainText(pixPayload.receipt.transactionId);
    await expect(modal).toContainText("PIX_OUT");
    await expect(modal).toContainText("COMPLETED");

    await page.keyboard.press("Escape");

    await expect(modal).toBeHidden();
    await expect(inspectBtn).toBeFocused();
  });

  test("triggers CSV and JSON statement exports", async ({ page }) => {
    await page.goto("/workspace?module=statement");

    const csvBtn = page.getByTestId("export-statement-csv-btn");
    const jsonBtn = page.getByTestId("export-statement-json-btn");
    await expect(csvBtn).toBeEnabled();
    await expect(jsonBtn).toBeEnabled();

    const [csvDownload] = await Promise.all([
      page.waitForEvent("download"),
      csvBtn.click(),
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(
      /^greias-statement-\d+\.csv$/,
    );

    const [jsonDownload] = await Promise.all([
      page.waitForEvent("download"),
      jsonBtn.click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(
      /^greias-statement-\d+\.json$/,
    );
  });
});