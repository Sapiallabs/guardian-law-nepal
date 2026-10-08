import { expect, type Page } from "@playwright/test";

export const e2eUsers = {
  editor: "e2e-editor@guardian-law.test",
  reader: "e2e-reader@guardian-law.test",
  superAdmin: "e2e-super@guardian-law.test",
} as const;

export type E2ERole = keyof typeof e2eUsers;

function getE2EPassword() {
  const password = process.env.E2E_TEST_PASSWORD;
  if (!password) {
    throw new Error("E2E_TEST_PASSWORD must be supplied by the browser test runner.");
  }
  return password;
}

export async function signIn(page: Page, role: E2ERole, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(e2eUsers[role]);
  await page.getByLabel("Password").fill(getE2EPassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
}

export async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
}
