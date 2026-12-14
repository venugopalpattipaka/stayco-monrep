import { expect, test } from "@playwright/test";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

type AppKey = "guest-web" | "host-web" | "admin-web" | "support-web";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

function startStaticAppServer(
  appName: AppKey,
): Promise<{ url: string; close: () => Promise<void> }> {
  const distDir = path.resolve(process.cwd(), "dist", appName);
  const indexHtmlPath = path.join(distDir, "index.html");
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(
      `Missing built app output at ${indexHtmlPath}. Run 'node scripts/build-web-app.mjs all staging' first.`,
    );
  }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    const relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, "");
    const candidate = path.resolve(distDir, relPath);

    let targetFile = indexHtmlPath;
    if (
      relPath &&
      candidate.startsWith(distDir + path.sep) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      targetFile = candidate;
    }

    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream" });
    fs.createReadStream(targetFile).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error(`Unable to determine port for ${appName}`));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise<void>((closeResolve, closeReject) => {
            server.close((err) => (err ? closeReject(err) : closeResolve()));
          }),
      });
    });
  });
}

test.describe("Phase 2 independent web app separation", () => {
  const servers: Partial<Record<AppKey, { url: string; close: () => Promise<void> }>> = {};

  test.beforeAll(async () => {
    const apps: AppKey[] = ["guest-web", "host-web", "admin-web", "support-web"];
    await Promise.all(
      apps.map(async (app) => {
        servers[app] = await startStaticAppServer(app);
      }),
    );
  });

  test.afterAll(async () => {
    await Promise.all(
      Object.values(servers)
        .filter((s): s is { url: string; close: () => Promise<void> } => Boolean(s))
        .map((s) => s.close()),
    );
  });

  test("guest-web serves guest routes and isolates admin/host console routes", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const baseUrl = servers["guest-web"]!.url;
    await page.goto(`${baseUrl}/`);
    await expect(page).toHaveTitle(/StayCo/i);
    const header = page.locator("header").first();
    await expect(header).toBeVisible();
    // Verify Tailwind CSS utilities compiled for src/ components when building separated apps
    await expect(header.locator("> div").first()).toHaveCSS("display", "flex");
    const logo = header.locator('img[alt="StayCo"]').first();
    await expect(logo).toBeVisible();
    expect(await logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(
      true,
    );

    await page.goto(`${baseUrl}/search`);
    await expect(page).toHaveURL(/\/search/);

    await page.goto(`${baseUrl}/admin/payouts`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    await page.goto(`${baseUrl}/host/earnings`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("host-web blocks unauthenticated access and omits guest/admin routes", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route(/^https:\/\/(stayo-staging|stayco\.app)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>Sign in via StayCo entry</h1></body></html>",
      }),
    );

    const baseUrl = servers["host-web"]!.url;
    await page.goto(`${baseUrl}/host/dashboard`);
    await expect(
      page.getByRole("heading", {
        name: /Accounts are not configured|Sign in|Welcome back|Sign in via StayCo entry/i,
      }),
    ).toBeVisible();

    await page.goto(`${baseUrl}/admin/payouts`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    await page.goto(`${baseUrl}/search`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("admin-web blocks unauthenticated access and omits guest/host routes", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route(/^https:\/\/(stayo-staging|stayco\.app)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>Sign in via StayCo entry</h1></body></html>",
      }),
    );

    const baseUrl = servers["admin-web"]!.url;
    await page.goto(`${baseUrl}/admin/payouts`);
    await expect(
      page.getByRole("heading", {
        name: /Accounts are not configured|Sign in|Welcome back|Sign in via StayCo entry/i,
      }),
    ).toBeVisible();

    await page.goto(`${baseUrl}/search`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    await page.goto(`${baseUrl}/host/dashboard`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("support-web blocks unauthenticated access and isolates admin financial routes", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route(/^https:\/\/(stayo-staging|stayco\.app)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>Sign in via StayCo entry</h1></body></html>",
      }),
    );

    const baseUrl = servers["support-web"]!.url;
    await page.goto(`${baseUrl}/tickets`);
    await expect(
      page.getByRole("heading", {
        name: /Accounts are not configured|Sign in|Welcome back|Sign in via StayCo entry/i,
      }),
    ).toBeVisible();

    await page.goto(`${baseUrl}/admin/payouts`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    await page.goto(`${baseUrl}/search`);
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("all separated web apps render cleanly on tablet viewport without uncaught errors", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route(/^https:\/\/(stayo-staging|stayco\.app)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><main>Sign in redirect</main></body></html>",
      }),
    );

    for (const app of ["guest-web", "host-web", "admin-web", "support-web"] as const) {
      await page.goto(`${servers[app]!.url}/`);
      await expect(page.locator("body")).not.toBeEmpty();
    }

    expect(errors).toEqual([]);
  });
});
