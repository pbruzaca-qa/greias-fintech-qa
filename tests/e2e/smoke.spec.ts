import { expect, test } from "@playwright/test";

test.describe("Smoke — Landing, Navigation & Environment Controls", () => {
  test.beforeEach(async ({ request }) => {
    const resetResponse = await request.post("/api/reset");
    expect(resetResponse.ok()).toBeTruthy();
  });

  test("renders landing page hero, core pillars, and header controls without runtime errors", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(error);
    });

    await page.goto("/");

    await expect(page).toHaveTitle(/GRÉIAS/);

    await expect(page.getByTestId("brand-home-link")).toBeVisible();
    await expect(page.getByTestId("brand-home-link")).toContainText("GRÉIAS");
    await expect(page.getByTestId("educational-notice")).toHaveText(
      "Educational environment. All operations are fictional.",
    );
    await expect(page.getByTestId("reset-environment-btn")).toBeEnabled();

    const studyHubToggle = page.getByTestId("study-hub-toggle");
    await expect(studyHubToggle).toBeVisible();
    await expect(studyHubToggle).toContainText("QA // Study Hub");
    await expect(studyHubToggle).toHaveAttribute("aria-expanded", "false");

    const chaosToggle = page.getByTestId("chaos-drawer-toggle");
    await expect(chaosToggle).toBeVisible();
    await expect(chaosToggle).toContainText("QA // Chaos Monkey");
    await expect(chaosToggle).toHaveAttribute("aria-expanded", "false");

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Banking, stripped to pure precision\./i,
      }),
    ).toBeVisible();

    await expect(page.getByTestId("open-account-cta")).toHaveAttribute(
      "href",
      "/open-account",
    );
    await expect(page.getByTestId("explore-card-cta")).toHaveAttribute(
      "href",
      "/workspace",
    );

    await expect(page.getByTestId("pillar-01")).toHaveAttribute(
      "href",
      "/workspace?module=transfers",
    );
    await expect(page.getByTestId("pillar-01")).toContainText(
      "INSTANT TRANSFERS",
    );

    await expect(page.getByTestId("pillar-02")).toHaveAttribute(
      "href",
      "/workspace?module=card",
    );
    await expect(page.getByTestId("pillar-02")).toContainText(
      "SMART CARD CONTROL",
    );

    await expect(page.getByTestId("pillar-03")).toHaveAttribute(
      "href",
      "/workspace?module=statement",
    );
    await expect(page.getByTestId("pillar-03")).toContainText("LIVE STATEMENT");

    expect(pageErrors).toEqual([]);
  });

  test("navigates to open-account and workspace from primary CTAs", async ({
    page,
  }) => {
    await page.goto("/");

    await page.getByTestId("open-account-cta").click();
    await expect(page).toHaveURL(/\/open-account$/);

    await page.getByTestId("brand-home-link").click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByTestId("explore-card-cta").click();
    await expect(page).toHaveURL(/\/workspace$/);
  });

  test("resets environment from header and allows dismissing status banner", async ({
    page,
  }) => {
    await page.goto("/");

    await page.getByTestId("reset-environment-btn").click();

    const banner = page.getByTestId("reset-status-banner");
    await expect(banner).toBeVisible();

    await page.getByRole("button", { name: "Dismiss notification" }).click();
    await expect(banner).toBeHidden();
  });
});