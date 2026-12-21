import { test, expect } from "@playwright/test";
test("customer, provider and reviewer journey", async ({
  page,
  context,
  request,
}) => {
  const errors: string[] = [];
  context.on("weberror", (e) => errors.push(e.error().message));
  expect((await request.get("/api/dashboard")).status()).toBe(401);
  expect(
    (
      await request.post("/api/test/generate-leads", { data: { count: 20 } })
    ).status(),
  ).toBe(401);
  expect(
    (await request.post("/api/webhook/payment-success", { data: {} })).status(),
  ).toBe(401);
  const fit = async (name: string) => {
    for (const width of [360, 390, 768, 1024, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 920 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (process.env.SHOTS && [390, 1366].includes(width))
        await page.screenshot({
          path: process.env.SHOTS + "/" + name + width + ".png",
          fullPage: true,
        });
    }
  };
  await page.goto("/");
  await fit("home");
  await page.goto("/dashboard");
  await page.getByLabel("Password").fill("local-only-playwright");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Sign in");
  await expect(page.getByText("Provider 1", { exact: true })).toBeVisible();
  const customer = await context.newPage();
  await customer.goto("/request-service");
  const submit = () =>
    customer.getByRole("button", { name: "Submit enquiry" }).click();
  await submit();
  await expect(customer.getByText("Enter your full name")).toBeVisible();
  async function fill(service: string) {
    await customer.getByLabel("Full name").fill("Nira Demo");
    await customer.getByLabel("Mobile number").fill("9999999999");
    await customer.getByLabel("City").fill("Pune");
    await customer.getByLabel("Service type").selectOption(service);
    await customer.getByLabel("Requirement").fill("Please contact me.");
    await submit();
  }
  await fill("1");
  await expect(customer.getByText("Enquiry received")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(3, { timeout: 12000 });
  await customer.getByText("Submit another enquiry").click();
  await fill("1");
  await expect(customer.getByText(/already has/)).toBeVisible();
  await fill("2");
  await expect(customer.getByText("Enquiry received")).toBeVisible();
  await customer.close();
  await page.bringToFront();
  await page.locator("tbody button").first().click();
  await expect(page.getByText("Why these providers?")).toBeVisible();
  await click("Close");
  await page.goto("/test-tools");
  await page.getByRole("checkbox").check();
  await click("Generate 10 simultaneously");
  await expect(page.getByText("All integrity checks passed")).toBeVisible({
    timeout: 15000,
  });
  await fit("tools");
  await click("Notifications");
  await page.getByText("Retry delivery").first().click();
  await expect(page.getByText("Notification sent")).toBeVisible();
  await click("Payments");
  await click("Create pending payment");
  await click("Invalid signature");
  await expect(page.getByText(/Error · Invalid signature/)).toBeVisible();
  for (const [name, result] of [
    ["Simulate success", "success"],
    ["Replay webhook", "ignored"],
    ["Create pending payment", ""],
    ["Simulate failure", "failed"],
  ]) {
    await click(name);
    if (result)
      await expect(page.getByText("Callback · " + result)).toBeVisible();
  }
  await click("Pending");
  await page
    .getByRole("button", { name: "Retry", exact: true })
    .first()
    .click();
  await expect(page.getByText("Enquiry allocated")).toBeVisible();
  await page.goto("/dashboard");
  await click("Next");
  await expect(page.getByText(/Page 2/)).toBeVisible();
  await page.getByLabel("Search leads").fill("Nira");
  await page.getByLabel("Filter service").selectOption("2");
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await click("Clear");
  await expect(page.locator("tbody tr")).toHaveCount(8);
  await fit("dashboard");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByText("Test tools").click();
  await click("Integrity");
  await click("Run integrity check");
  await expect(page.getByText("All integrity checks passed")).toBeVisible();
  await page.goto("/request-service");
  await fit("form");
  expect(errors).toEqual([]);
});
