import { expect, test } from "@playwright/test";

test.describe("Session Isolation — Independent Visitor Sandboxes", () => {
  test("isolates accounts, balances, and statements across two concurrent visitors", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();

    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();

      // Visitor A opens a custom digital account and sends a Pix transfer
      await pageA.goto("/open-account");
      await pageA.getByTestId("input-full-name").fill("Helena Vance");
      await pageA.getByTestId("input-email").fill("helena.iso@fictional.test");
      await pageA.getByTestId("input-document-id").fill("12345678901");
      await pageA.getByTestId("input-initial-deposit").fill("4200.00");
      await pageA.getByTestId("checkbox-accept-terms").check();
      await pageA.getByTestId("submit-open-account-btn").click();

      await expect(pageA).toHaveURL(/\/workspace$/);
      await expect(pageA.getByTestId("workspace-account-holder")).toHaveText(
        "Helena Vance"
      );
      await expect(pageA.getByTestId("workspace-balance")).toHaveText(
        "$4,200.00"
      );

      await pageA.goto("/workspace?module=transfers");
      await pageA.getByTestId("quickfill-pix-email").click();
      await pageA.getByTestId("input-pix-amount").fill("200.00");
      await pageA.getByTestId("input-pix-memo").fill("Isolated Visitor A Pix");
      await pageA.getByTestId("submit-pix-btn").click();

      await expect(pageA.getByTestId("transfer-receipt")).toBeVisible();
      await expect(pageA.getByTestId("workspace-balance")).toHaveText(
        "$4,000.00"
      );

      // Visitor B opens workspace independently and must see untouched Perseu B. baseline
      await pageB.goto("/workspace?module=statement");
      await expect(pageB.getByTestId("workspace-account-holder")).toHaveText(
        "Perseu B."
      );
      await expect(pageB.getByTestId("workspace-balance")).toHaveText(
        "$12,500.00"
      );
      await expect(pageB.getByTestId("live-statement-table")).not.toContainText(
        "Isolated Visitor A Pix"
      );
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("isolates Chaos Monkey faults and environment reset per visitor session", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();

    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();

      // Visitor B creates a custom account
      await pageB.goto("/open-account");
      await pageB.getByTestId("input-full-name").fill("Apollo Greias");
      await pageB.getByTestId("input-email").fill("apollo.iso@fictional.test");
      await pageB.getByTestId("input-document-id").fill("98765432100");
      await pageB.getByTestId("input-initial-deposit").fill("8000.00");
      await pageB.getByTestId("checkbox-accept-terms").check();
      await pageB.getByTestId("submit-open-account-btn").click();

      await expect(pageB).toHaveURL(/\/workspace$/);
      await expect(pageB.getByTestId("workspace-account-holder")).toHaveText(
        "Apollo Greias"
      );

      // Visitor A enables HTTP 500 outage in Chaos Monkey
      await pageA.goto("/workspace");
      await pageA.getByTestId("chaos-drawer-toggle").click();
      await pageA.getByTestId("chaos-force-500-toggle").click();
      await pageA.keyboard.press("Escape");
      await pageA.reload();

      await expect(
        pageA.getByText(/Unable to load account snapshot/i)
      ).toBeVisible();
      await expect(pageA.getByTestId("chaos-drawer-toggle")).toContainText(
        "QA // Chaos Active"
      );

      // Visitor B remains unaffected by Visitor A's HTTP 500 Chaos outage
      await pageB.reload();
      await expect(pageB.getByTestId("workspace-account-holder")).toHaveText(
        "Apollo Greias"
      );
      await expect(pageB.getByTestId("workspace-balance")).toHaveText(
        "$8,000.00"
      );
      await expect(pageB.getByTestId("chaos-drawer-toggle")).toContainText(
        "QA // Chaos Monkey"
      );

      // Visitor A recovers and resets environment; Visitor B's account must remain intact
      await pageA.getByTestId("chaos-drawer-toggle").click();
      await pageA.getByTestId("chaos-disable-all-btn").click();
      await pageA.keyboard.press("Escape");

      await pageA.getByTestId("reset-environment-btn").click();
      await expect(pageA.getByTestId("reset-status-banner")).toBeVisible();
      await expect(pageA.getByTestId("workspace-account-holder")).toHaveText(
        "Perseu B."
      );

      await pageB.reload();
      await expect(pageB.getByTestId("workspace-account-holder")).toHaveText(
        "Apollo Greias"
      );
      await expect(pageB.getByTestId("workspace-balance")).toHaveText(
        "$8,000.00"
      );

      // /api/health without session cookie stays read-only baseline
      const statelessHealthRes = await pageA.request.get("/api/health", {
        headers: { Cookie: "" },
      });
      expect(statelessHealthRes.ok()).toBeTruthy();
      const healthBody = (await statelessHealthRes.json()) as {
        status: string;
        activeAccountHolder: string;
        chaosEnabled: boolean;
      };
      expect(healthBody.status).toBe("ok");
      expect(healthBody.activeAccountHolder).toBe("Perseu B.");
      expect(healthBody.chaosEnabled).toBe(false);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
