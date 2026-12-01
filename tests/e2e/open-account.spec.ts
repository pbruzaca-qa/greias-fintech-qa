import { expect, test } from "@playwright/test";

test.describe("Account Opening — Onboarding & KYC Validation", () => {
  test.beforeEach(async ({ request }) => {
    const resetResponse = await request.post("/api/reset");
    expect(resetResponse.ok()).toBeTruthy();
  });

  test("creates a valid digital account, masks Tax ID, and redirects to workspace with initial balance", async ({
    page,
  }) => {
    await page.goto("/open-account");

    await expect(
      page.getByRole("heading", { level: 1, name: "Open Digital Account" }),
    ).toBeVisible();

    await page.getByTestId("input-full-name").fill("Helena Vance");
    await page.getByTestId("input-email").fill("helena.vance@fictional.test");

    const documentInput = page.getByTestId("input-document-id");
    await documentInput.fill("12345678901");
    await expect(documentInput).toHaveValue("123.456.789-01");

    await page.getByTestId("input-initial-deposit").fill("4200.50");
    await page.getByTestId("checkbox-accept-terms").check();

    await page.getByTestId("submit-open-account-btn").click();

    await expect(page).toHaveURL(/\/workspace$/);
    await expect(page.getByTestId("workspace-account-holder")).toHaveText(
      "Helena Vance",
    );
    await expect(page.getByTestId("workspace-balance")).toHaveText(
      "$4,200.50",
    );
  });

  test("blocks repeated-digit Tax ID, invalid/excessive deposit, and unaccepted terms", async ({
    page,
  }) => {
    await page.goto("/open-account");

    await page.getByTestId("input-full-name").fill("Helena Vance");
    await page.getByTestId("input-email").fill("helena.vance@fictional.test");
    await page.getByTestId("input-document-id").fill("11111111111");
    await page.getByTestId("input-initial-deposit").fill("-10");

    await page.getByTestId("submit-open-account-btn").click();

    await expect(page).toHaveURL(/\/open-account$/);
    await expect(page.getByTestId("error-document-id")).toHaveText(
      "Repeated single-digit Tax IDs are not permitted.",
    );
    await expect(page.getByTestId("error-initial-deposit")).toHaveText(
      "Enter a valid non-negative amount with up to 2 decimal places (e.g., 1500.00).",
    );
    await expect(page.getByTestId("error-accept-terms")).toHaveText(
      "You must acknowledge that this is an educational environment with fictional operations.",
    );

    await page.getByTestId("input-initial-deposit").fill("100000.01");
    await page.getByTestId("submit-open-account-btn").click();

    await expect(page.getByTestId("error-initial-deposit")).toHaveText(
      "Initial fictional deposit cannot exceed $100,000.00.",
    );
  });

  test("allows navigating directly to the default seed account (Perseu B.)", async ({
    page,
  }) => {
    await page.goto("/open-account");

    await page.getByTestId("use-seed-account-link").click();

    await expect(page).toHaveURL(/\/workspace$/);
    await expect(page.getByTestId("workspace-account-holder")).toHaveText(
      "Perseu B.",
    );
  });
});