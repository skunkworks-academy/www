import { test, expect } from "@playwright/test";

const baseURL = new URL(process.env.SKW_TEST_ORIGIN || "http://127.0.0.1:4175").origin;

async function useStagedAssets(context) {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)) return;
  await context.route(/^https:\/\/(?:www\.)?skunkworksacademy\.com\/assets\//, async route => {
    const requested = new URL(route.request().url());
    const response = await context.request.get(baseURL + requested.pathname + requested.search);
    await route.fulfill({ response });
  });
}

test.beforeEach(async ({ context }) => useStagedAssets(context));
const routes = [
  "/", "/learn/", "/ibm/", "/microsoft/", "/cisco/", "/comptia/",
  "/course-registration/", "/forms/", "/self-paced/", "/slides/", "/plugins/academy-learning-design/"
];

for (const route of routes) {
  test(`${route} satisfies the public platform contract`, async ({ page }) => {
    const failedAssets = [];
    page.on("response", response => {
      const url = new URL(response.url());
      if (url.origin !== baseURL) return;
      if (/\.(?:css|js)(?:\?|$)/i.test(url.pathname) && response.status() >= 400) {
        failedAssets.push(`${response.status()} ${url.pathname}`);
      }
    });

    await page.goto(baseURL + route, { waitUntil: "networkidle" });

    await expect(page.locator("body")).toBeVisible();
    await expect(page.locator(".swa-global-nav")).toBeVisible();

    const favicons = page.locator('link[data-skunkworks-favicon="canonical"]');
    const faviconCount = await favicons.count();
    expect(faviconCount, `missing canonical favicon set on ${route}`).toBeGreaterThan(0);
    const faviconKeys = await favicons.evaluateAll(nodes =>
      nodes.map(node => `${node.getAttribute("href") || ""}|${node.getAttribute("media") || ""}|${node.getAttribute("rel") || ""}`)
    );
    expect(new Set(faviconKeys).size, `duplicate canonical favicon entries on ${route}`).toBe(faviconKeys.length);

    const theme = page.locator('link[data-skunkworks-brand-theme="canonical"]');
    await expect(theme).toHaveCount(1);

    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveCount(1);
    const href = await canonical.getAttribute("href");
    expect(href).toMatch(/^https:\/\/(?:www\.)?skunkworksacademy\.com\//);

    const authLeak = await page.evaluate(() => {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i) || "");
      for (let i = 0; i < sessionStorage.length; i++) keys.push(sessionStorage.key(i) || "");
      return keys.filter(key => /msal|access.?token|id.?token|refresh.?token/i.test(key));
    });
    expect(authLeak, `public route ${route} leaked browser auth state`).toEqual([]);
    expect(failedAssets, `asset failures on ${route}`).toEqual([]);
  });
}

// Production records are never substituted with fixture data. Verify the error
// contract in staged CI; positive record/search tests require the live gateway.
for (const [route,vendor] of [
  ["/checkpoint/","checkpoint"],["/cisco/","cisco"],["/comptia/","comptia"],
  ["/ibm/","ibm"],["/microsoft/","microsoft"],["/paloalto/","palo-alto"],
  ["/redhat/","red-hat"],["/sap/","sap"]
]) {
  test(`${route} catalogue fails closed and switches resource types`,async ({page})=>{
    const relay="https://skunkworks-academy-public-catalogue.burnt-exe.chatgpt.site";
    await page.route(relay+"/**",r=>r.abort());
    await page.goto(baseURL+route,{waitUntil:"domcontentloaded"});
    const panel=page.locator(`[data-academy-live-catalogue="${vendor}"]`);
    await expect(panel).toBeVisible();
    await expect(panel.locator("[data-alc-status]")).toContainText(/unavailable/i);
    await expect(panel.locator(".alc-card")).toHaveCount(0);
    await expect(panel.locator("[data-alc-search]")).toBeDisabled();
    for(const resource of ["tracks","certifications","catalogue"]){
      const request=page.waitForRequest(r=>r.url()===relay+"/api/v1/"+resource+"?vendor="+vendor);
      await panel.locator("[data-alc-resource]").selectOption(resource);
      await request;
      await expect(panel.locator("[data-alc-status]")).toContainText(/unavailable/i);
      await expect(panel.locator(".alc-card")).toHaveCount(0);
    }
    const retry=page.waitForRequest(r=>r.url()===relay+"/api/v1/catalogue?vendor="+vendor);
    await panel.locator("[data-alc-retry]").click();
    await retry;
    await expect(panel.locator("[data-alc-status]")).toContainText(/unavailable/i);
    await expect(panel.locator(".alc-card")).toHaveCount(0);
  });
}

test("responsive shell fits mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseURL + "/", { waitUntil: "networkidle" });
  const width = await page.locator("body").evaluate(el => el.scrollWidth);
  expect(width).toBeLessThanOrEqual(392);
  await expect(page.locator(".swa-global-nav")).toBeVisible();
});


test("Learning Design plugin page provides accessible visual and functional controls in both themes", async ({ browser }) => {
  for (const width of [390, 1440]) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme });
    await useStagedAssets(context);
    const page = await context.newPage();
    try {
      await page.goto(baseURL + "/plugins/academy-learning-design/", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: /Learning design that follows your standards/i })).toBeVisible();
      await expect(page.locator(".swa-global-nav")).toBeVisible();
      await expect(page.locator(".swa-global-footer")).toBeVisible();
      await expect(page.getByRole("link", { name: /Open the ChatGPT plugin/i })).toBeVisible();
      await expect(page.locator('img[src="/assets/plugins/academy-learning-design.svg"]')).toBeVisible();
      await page.locator(".ald-faq summary").first().click();
      await expect(page.locator(".ald-faq details").first()).toHaveAttribute("open", "");
      const dimensions = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth
      }));
      expect(dimensions.scrollWidth, "Unexpected horizontal overflow in " + theme).toBeLessThanOrEqual(dimensions.viewportWidth + 2);
      await expect(page.locator(".ald-hero")).toHaveAttribute("data-swa-surface-tone", "dark");
      for (const selector of [".ald-card", ".ald-btn", ".ald-hero h1", ".ald-hero__lead"]) {
      for (const element of await page.locator(selector).all()) {
      const ratio = await element.evaluate(card => {
        const fg = getComputedStyle(card.querySelector("p") || card).color;
        let surface = card;
        while (surface.parentElement && getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") surface = surface.parentElement;
        const bg = getComputedStyle(surface).backgroundColor;
        const rgb = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
        const luminance = value => {
          const channels = rgb(value).map(channel => {
            const c = channel / 255;
            return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
          });
          return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
        };
        const values = [luminance(fg), luminance(bg)].sort((a,b) => b-a);
        return (values[0] + 0.05) / (values[1] + 0.05);
      });
      expect(ratio, selector + " text contrast in " + theme + " at " + width + "px").toBeGreaterThanOrEqual(4.5);
      }
      }
      await page.locator("#ald-copy-prompt").click();
      await expect(page.locator("#ald-copy-status")).toContainText(/copied|unavailable|blocked/i);
    } finally {
      await context.close();
    }
  }
  }
});


test("global footer is monochrome in light and dark modes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseURL + "/courses/", { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.setItem("swa-theme", "light"));
  await page.reload({ waitUntil: "networkidle" });

  const footer = page.locator(".swa-global-footer");
  await expect(footer).toHaveCount(1);

  const light = await footer.evaluate((element) => {
    const style = getComputedStyle(element);
    const icon = element.querySelector(".swa-global-footer__social-icon");
    return {
      background: style.backgroundColor,
      color: style.color,
      iconColor: icon ? getComputedStyle(icon).color : "",
    };
  });

  expect(light.background).toBe("rgb(255, 255, 255)");
  expect(light.color).toBe("rgb(0, 0, 0)");
  if (light.iconColor) expect(light.iconColor).toBe("rgb(0, 0, 0)");

  await page.evaluate(() => localStorage.setItem("swa-theme", "dark"));
  await page.reload({ waitUntil: "networkidle" });

  const dark = await page.locator(".swa-global-footer").evaluate((element) => {
    const style = getComputedStyle(element);
    const icon = element.querySelector(".swa-global-footer__social-icon");
    return {
      background: style.backgroundColor,
      color: style.color,
      iconColor: icon ? getComputedStyle(icon).color : "",
    };
  });

  expect(dark.background).toBe("rgb(0, 0, 0)");
  expect(dark.color).toBe("rgb(255, 255, 255)");
  if (dark.iconColor) expect(dark.iconColor).toBe("rgb(255, 255, 255)");
});


const socialDestinations = [
  ['https://www.linkedin.com/company/skunkworksacademy', 'LinkedIn · Skunkworks Academy'],
  ['https://www.linkedin.com/company/skunkworks-africa', 'LinkedIn · Skunkworks Africa'],
  ['https://www.youtube.com/@SkunkworksAcademy', 'YouTube'],
  ['https://blog.skunkworksacademy.com/', 'Blog & Articles'],
  ['https://www.facebook.com/SkunkworksAcademy/', 'Facebook'],
  ['https://www.instagram.com/skunkworks.academy/', 'Instagram'],
  ['https://www.skunkworksacademy.com/forms/', 'Forms']
];

const esimFooterBase = '/courses/esim-compliance-essentials';
const footerRoutes = ['/', '/course-registration/', esimFooterBase,
  ...['ecosystem', 'standards', 'assurance', 'trust', 'simphone', 'capstone'].map((slug, index) =>
    `${esimFooterBase}/module-${String(index + 1).padStart(2, '0')}-${slug}`)];
for (const route of footerRoutes) {
  test(`compact accessible shared footer reflows at phone, tablet and desktop widths: ${route}`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(baseURL + route, { waitUntil: 'domcontentloaded' });
    const footer = page.locator('.swa-global-footer');
    const links = footer.locator('.swa-global-footer__social-link');
    await expect(footer).toHaveCount(1);
    await expect(links).toHaveCount(7);
    await expect(footer.locator('a')).toHaveCount(17);
    for (const [index, [href, name]] of socialDestinations.entries()) {
      await expect(links.nth(index)).toHaveAttribute('href', href);
      await expect(links.nth(index)).toHaveAttribute('title', name);
      await expect(links.nth(index)).toHaveAccessibleName(index === 3 || index === 6 ? name : name + ' (opens in a new tab)');
      await expect(links.nth(index)).toHaveText('');
      await expect(links.nth(index).locator('svg')).toHaveAttribute('aria-hidden', 'true');
    }
    for (const theme of ['light', 'dark']) {
      // Drive the existing theme control on a narrow screen; don't introduce a second preference store.
      await page.setViewportSize({ width: 320, height: 844 });
      await footer.locator('summary').click();
      const themeMenu = footer.locator('.swa-global-footer__theme-menu');
      await expect(themeMenu).toBeVisible();
      const menuBox = await themeMenu.boundingBox();
      expect(menuBox.x).toBeGreaterThanOrEqual(0);
      expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(320);
      await footer.getByRole('button', { name: theme === 'dark' ? 'Dark' : 'Light', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(footer).toHaveCSS('background-color', theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)');
      await expect(links.first().locator('svg')).toHaveCSS('color', theme === 'dark' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)');
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const measurements = await footer.evaluate(el => {
          const boxes = [...el.querySelectorAll('.swa-global-footer__social-link')].map(link => {
            const rect = link.getBoundingClientRect();
            const icon = link.querySelector('svg').getBoundingClientRect();
            return { top: Math.round(rect.top), left: rect.left, right: rect.right,
              width: rect.width, height: rect.height, iconWidth: icon.width,
              iconHeight: icon.height, color: getComputedStyle(link.querySelector('svg')).color };
          });
          const social = el.querySelector('.swa-global-footer__social').getBoundingClientRect();
          return { boxes, width: el.clientWidth, scroll: el.scrollWidth, pageWidth: document.documentElement.scrollWidth, socialHeight: social.height };
        });
        expect(measurements.scroll, 'footer must not overflow').toBeLessThanOrEqual(measurements.width + 1);
        expect(measurements.pageWidth, 'page must not overflow').toBeLessThanOrEqual(width + 3);
        expect(new Set(measurements.boxes.map(box => box.top)).size).toBe(width === 320 ? 2 : 1);
        expect(measurements.socialHeight).toBeLessThanOrEqual(width === 320 ? 105 : 56);
        for (const box of measurements.boxes) {
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.iconWidth).toBe(20);
          expect(box.iconHeight).toBe(20);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(width);
          expect(box.color).toBe(theme === 'dark' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)');
        }
      }
    }
    await links.first().focus();
    await expect(links.first()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(links.nth(1)).toBeFocused();
  });
}
