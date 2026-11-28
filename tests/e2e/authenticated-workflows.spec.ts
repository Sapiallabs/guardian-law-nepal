import { expect, test } from "@playwright/test";

import { expectNoHorizontalOverflow, signIn } from "./fixtures";

async function openFixtureSourceForEditing(page: Parameters<typeof signIn>[0]) {
  const family = page.getByRole("button", { name: /E2E Commercial Law/ });
  if ((await family.getAttribute("aria-expanded")) !== "true") {
    await family.click();
  }
  await page.getByRole("link", { name: /E2E Companies Act 2082/ }).click();
  await page
    .getByRole("link", { name: /Section 1 — Registration/ })
    .click();
}

test.describe.serial("authenticated legal workflows", () => {
  test.setTimeout(90_000);

  test("Library groups published instruments and keeps the header usable on mobile", async ({ page }) => {
    await signIn(page, "reader", "/laws");
    await expect(page.getByRole("heading", { level: 1, name: "Legal Library" })).toBeVisible();

    const family = page.getByRole("button", { name: /E2E Commercial Law/ });
    if ((await family.getAttribute("aria-expanded")) !== "true") {
      await family.click();
    }
    await expect(
      page.getByRole("link", { name: "E2E Companies Act 2082" }),
    ).toBeVisible();
    await expect(page.getByText("E2E Draft draftonlyterm Directive")).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/laws");
    await expectNoHorizontalOverflow(page);
    await page.getByLabel("Open navigation menu").click();
    await expect(page.getByRole("link", { name: "Library" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Community", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "My Community" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Search" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Start Drafting" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
    const globalSearch = page.getByRole("search", { name: "Search Guardian Learning Hub" });
    await globalSearch.getByLabel("Search Acts, sections, rules, and keywords").fill('"Registration e2e phrase"');
    await globalSearch.getByRole("button", { name: "Submit search" }).click();
    await expect(page).toHaveURL(/\/search\?q=%22Registration%20e2e%20phrase%22/);
    await expect(page.getByLabel("Keyword", { exact: true })).toHaveValue('"Registration e2e phrase"');
    await expectNoHorizontalOverflow(page);
  });

  test("Start Drafting is available to editors while role boundaries remain server-enforced", async ({ page }) => {
    await signIn(page, "editor", "/admin/laws");
    await expect(page.getByRole("heading", { level: 1, name: "Start Drafting" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create Legal Family" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Add Instrument" })).toBeVisible();
    await expect(page.getByText("E2E Commercial Law")).toBeVisible();
    await expect(page.getByText("Published", { exact: true }).first()).toBeVisible();

    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/unauthorized$/);
    await expect(
      page.getByRole("heading", { name: "You do not have permission for this area." }),
    ).toBeVisible();

    await signIn(page, "reader", "/admin/laws");
    await expect(page).toHaveURL(/\/unauthorized$/);
    await expect(
      page.getByRole("heading", { name: "You do not have permission for this area." }),
    ).toBeVisible();

    await signIn(page, "superAdmin", "/admin/users");
    await expect(page.getByRole("heading", { level: 1, name: "Users & roles" })).toBeVisible();
    await expect(page.getByText("E2E General User")).toBeVisible();
  });

  test("published-only search opens reader context, highlights, and automatically scrolls", async ({ page }) => {
    await signIn(page, "reader", "/search");
    await page.getByLabel("Keyword", { exact: true }).fill("uniquee2ekeyword");
    await page
      .getByRole("combobox", { name: "Legal Family", exact: true })
      .selectOption({ label: "E2E Commercial Law" });
    await page
      .getByRole("combobox", { name: "Instrument", exact: true })
      .selectOption({ label: "E2E Companies Act 2082 · ACT" });
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/q=uniquee2ekeyword/);
    await expect(page.getByRole("heading", { name: /Section 1 — Registration/ })).toBeVisible();
    await expect(page.locator("mark").filter({ hasText: "uniquee2ekeyword" })).toBeVisible();

    await page.goto("/search?q=draftonlyterm");
    await expect(page.getByText("No matching provisions found.")).toBeVisible();
    await expect(page.getByText("E2E Draft draftonlyterm Directive")).toHaveCount(0);

    await page.addInitScript(() => {
      const browserWindow = window as Window & { __e2eScrollIntoViewCalls?: number };
      browserWindow.__e2eScrollIntoViewCalls = 0;
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function scrollIntoView(...arguments_) {
        browserWindow.__e2eScrollIntoViewCalls =
          (browserWindow.__e2eScrollIntoViewCalls ?? 0) + 1;
        return original.apply(this, arguments_);
      };
    });
    await page.goto("/search?q=%22Registration%20e2e%20phrase%22");
    await page.getByRole("link", { name: /Section 1 — Registration/ }).click();
    await expect(page).toHaveURL(/\/laws\/e2e-companies-act\/sections\/.+\?search=/);
    await expect(page.getByText("1 of 2 matches")).toBeVisible();
    await expect(page.locator('[data-search-match="0"]')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => (window as Window & { __e2eScrollIntoViewCalls?: number }).__e2eScrollIntoViewCalls ?? 0))
      .toBeGreaterThan(0);
    await page.getByLabel("Next search match").click();
    await expect(page.getByText("2 of 2 matches")).toBeVisible();
    await expect(page.getByText("No user comments in this section.")).toBeVisible();
    await page.getByLabel("Clear search highlight").click();
    await expect(page).not.toHaveURL(/search=/);
    await expect(page.getByText("Search result for:")).toHaveCount(0);
  });

  test("legal editors can indent paragraphs with the keyboard and save the draft", async ({ page }) => {
    await signIn(page, "editor", "/admin/laws");
    await openFixtureSourceForEditing(page);
    await page.getByRole("button", { name: "Edit", exact: true }).click();

    const editor = page.getByRole("textbox", { name: "Legal text editor" });
    const paragraphs = editor.locator("p");
    await editor.click();
    await page.keyboard.press("Tab");
    await expect(paragraphs.first()).toHaveAttribute("data-indent", "1");

    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(paragraphs.nth(1)).toHaveAttribute("data-indent", "1");

    await page.keyboard.press("Control+a");
    await page.keyboard.press("Tab");
    await expect(paragraphs.first()).toHaveAttribute("data-indent", "2");
    await expect(paragraphs.nth(1)).toHaveAttribute("data-indent", "2");
    await page.keyboard.press("Shift+Tab");
    await expect(paragraphs.first()).toHaveAttribute("data-indent", "1");
    await expect(paragraphs.nth(1)).toHaveAttribute("data-indent", "1");

    await page.keyboard.press("Control+z");
    await expect(paragraphs.first()).toHaveAttribute("data-indent", "2");
    await page.keyboard.press("Control+y");
    await expect(paragraphs.first()).toHaveAttribute("data-indent", "1");
    await expect(paragraphs).toHaveCount(2);

    await paragraphs.first().click({ position: { x: 1, y: 10 } });
    await expect
      .poll(() => editor.evaluate((element) => {
        const paragraph = element.querySelector("p");
        const selection = window.getSelection();
        return Boolean(
          paragraph &&
          selection?.isCollapsed &&
          selection.anchorNode?.parentElement === paragraph &&
          selection.anchorOffset === 0,
        );
      }))
      .toBe(true);
    await page.keyboard.press("Backspace");
    await expect(paragraphs.first()).not.toHaveAttribute("data-indent", "1");
    await expect(paragraphs.nth(1)).toHaveAttribute("data-indent", "1");

    await paragraphs.nth(1).click();
    await page.keyboard.press("Control+m");
    await expect(page.getByRole("button", { name: "Save Draft" })).toBeFocused();
    await page.getByRole("button", { name: "Save Draft" }).click();
    await expect(page).toHaveURL(/message=draft-saved/);

    const reopenedEditor = page.getByRole("textbox", { name: "Legal text editor" });
    await expect(reopenedEditor.locator("p").nth(1)).toHaveAttribute("data-indent", "1");
  });

  test("related provisions work in both reader directions and editor controls update then remove the fixture link", async ({ page }) => {
    await signIn(page, "reader", "/laws/e2e-companies-act");
    const related = page.getByRole("region", { name: "Related provisions" });
    await expect(related.getByText("E2E Registration Rule 2082")).toBeVisible();
    await expect(related.getByText("Open →")).toBeVisible();
    await related.getByRole("link", { name: /E2E Registration Rule 2082/ }).click();
    await expect(page).toHaveURL(/\/laws\/e2e-registration-rule\/sections\//);
    await expect(related.getByText("E2E Companies Act 2082")).toBeVisible();

    await signIn(page, "editor", "/admin/laws");
    await openFixtureSourceForEditing(page);
    await expect(page.getByLabel("Paragraph style")).toHaveCount(0);
    await page.getByRole("button", { name: "Apply links" }).click();
    const applyLinks = page.locator("#apply-links-details");
    await expect(applyLinks.getByText("Applied links (2)", { exact: true })).toBeVisible();
    const targetOptions = await applyLinks
      .locator('select[name="targetSectionId"] option')
      .allTextContents();
    expect(targetOptions.join(" ")).not.toContain("E2E Companies Act 2082");
    expect(targetOptions.join(" ")).not.toContain("E2E Registration Rule 2082");

    const targetCard = applyLinks.locator("li").filter({ hasText: "E2E Registration Rule 2082" });
    await targetCard.getByRole("link", { name: "Edit" }).click();
    const editingCard = applyLinks
      .locator("li")
      .filter({ hasText: "E2E Registration Rule 2082" });
    await editingCard.getByLabel("Link text (optional)").fill("Updated browser-test procedure");
    await editingCard.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/message=link-saved/);

    await page.goto("/laws/e2e-registration-rule");
    await expect(related.getByText("E2E Companies Act 2082")).toBeVisible();
    await expect(related.getByText("Updated browser-test procedure")).toHaveCount(0);

    await page.goto("/admin/laws");
    await openFixtureSourceForEditing(page);
    await page.getByRole("button", { name: "Apply links" }).click();
    const refreshedApplyLinks = page.locator("#apply-links-details");
    const refreshedTargetCard = refreshedApplyLinks
      .locator("li")
      .filter({ hasText: "E2E Registration Rule 2082" });
    await refreshedTargetCard.getByRole("link", { name: "Edit" }).click();
    await expect(refreshedTargetCard.getByLabel("Link text (optional)")).toHaveValue(
      "Updated browser-test procedure",
    );
    await refreshedTargetCard.getByRole("button", { name: "Remove" }).click();
    await expect(page).toHaveURL(/message=link-removed/);
    await page.getByRole("button", { name: "Apply links" }).click();
    await expect(refreshedApplyLinks.getByText("Applied links (1)", { exact: true })).toBeVisible();

    await signIn(page, "reader", "/laws/e2e-companies-act");
    await expect(related.getByText("No related provisions for this section.")).toBeVisible();
  });
});
