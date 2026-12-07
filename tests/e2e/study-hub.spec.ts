import { expect, test } from "@playwright/test";

test.describe("QA // Study Hub Drawer — Navigation & Accessibility", () => {
  test.beforeEach(async ({ page }) => {
    const resetResponse = await page.request.post("/api/reset");
    expect(resetResponse.ok()).toBeTruthy();
  });

  test("opens Study Hub, switches modules, closes with Escape, and restores focus", async ({
    page,
  }) => {
    await page.goto("/");

    const studyHubToggle = page.getByTestId("study-hub-toggle");
    await studyHubToggle.click();

    const drawer = page.getByTestId("study-hub-drawer");
    await expect(drawer).toBeVisible();
    await expect(studyHubToggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("study-hub-close")).toBeFocused();

    const drawerTitle = drawer.locator("#study-hub-title");
    await expect(drawerTitle).toHaveText("ABOUT & HOW TO USE");

    await page.getByTestId("study-hub-tab-02").click();
    await expect(drawerTitle).toHaveText("BUSINESS RULES");

    await page.getByTestId("study-hub-tab-05").click();
    await expect(drawerTitle).toHaveText("QA BOARD");

    await page.getByTestId("study-hub-tab-07").click();
    await expect(drawerTitle).toHaveText("LAB COMMS");

    await page.keyboard.press("Escape");

    await expect(drawer).toBeHidden();
    await expect(studyHubToggle).toHaveAttribute("aria-expanded", "false");
    await expect(studyHubToggle).toBeFocused();
  });
});