import { expect, test } from "@playwright/test";

import { expectNoHorizontalOverflow, signIn } from "./fixtures";

test.describe.serial("Community posting and reader layout", () => {
  test("requires authentication to ask, then posts a body-only question readable to the public", async ({ page }) => {
    await page.goto("/community/ask");
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/my-community");
    await expect(page).toHaveURL(/\/login$/);

    await signIn(page, "reader", "/community/ask");
    await expect(page.getByText("Your question", { exact: true })).toBeVisible();
    await expect(page.getByText("Question title", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Category", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Tags", { exact: true })).toHaveCount(0);
    await expect(page.locator("#community-citation-picker")).toHaveCount(0);

    await page.getByLabel("Your question").fill("How can a tenant keep evidence of repair requests when a landlord does not reply?");
    await page.getByRole("button", { name: "Post Question" }).click();
    await expect(page).toHaveURL(/\/community\/questions\//);
    await expect(page.getByText("Your question was posted successfully.")).toBeVisible();
    await expect(page.getByRole("heading", { name: /How can a tenant keep evidence of repair requests/ })).toBeVisible();

    const publicQuestionUrl = page.url();
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto("/community");
    await expect(page.getByRole("link", { name: /How can a tenant keep evidence of repair requests/ })).toBeVisible();
    await page.goto("/my-community");
    await expect(page.getByRole("heading", { level: 1, name: "My Community" })).toBeVisible();
    await expect(page.getByText("Manage your questions, answers and discussions.")).toBeVisible();
    await expect(page.getByLabel("My Community summary").getByText("My Questions")).toBeVisible();
    await expect(page.getByLabel("My Community summary").getByText("1", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /How can a tenant keep evidence of repair requests/ })).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/my-community$/);

    await page.goto("/");
    await expect(page.getByRole("link", { name: "My Community" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recently viewed" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Bookmarks" })).toBeVisible();

    await page.context().clearCookies();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(publicQuestionUrl);
    await expect(page).toHaveURL(/\/community\/questions\//);
    await expect(page.getByRole("heading", { name: /How can a tenant keep evidence of repair requests/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("uses the available desktop width and remains readable without mobile overflow", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await signIn(page, "reader", "/laws/e2e-companies-act");
    await expect(page.locator("[data-law-reader-layout]")).toBeVisible();
    await expect(page.locator("[data-reader-columns]")).toBeVisible();
    await expect(page.locator(".law-reader-sidebar")).toBeVisible();

    const widths = await page.locator("[data-reader-columns]").evaluate((element) => {
      const related = element.querySelector(".law-reader-sidebar");
      const center = element.firstElementChild;
      return {
        center: center?.getBoundingClientRect().width ?? 0,
        related: related?.getBoundingClientRect().width ?? 0,
      };
    });
    expect(widths.center).toBeGreaterThan(600);
    expect(widths.related).toBeGreaterThan(280);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.locator("details > summary").filter({ hasText: "Contents" })).toBeVisible();
    await expect(page.locator(".law-reader-sidebar")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
