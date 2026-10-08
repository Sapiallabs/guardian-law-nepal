import { expect, test } from "@playwright/test";

test("the homepage identifies Guardian Learning Hub", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Guardian Learning Hub" }),
  ).toBeVisible();
});

test("unauthenticated visitors are redirected away from user administration", async ({ page }) => {
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
});

test("the protected users API returns 401 without a session", async ({ request }) => {
  const response = await request.get("/api/admin/users");
  expect(response.status()).toBe(401);
});
