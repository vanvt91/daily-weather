import { type Page, type Locator } from '@playwright/test';
import { logger } from '../utils/logger';

export abstract class BasePage {
  protected readonly page: Page;
  private initScriptInjected = false;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Inject the navigator.webdriver mask once per page instance.
   * addInitScript persists across navigations; calling it repeatedly is harmless
   * but wasteful. Calling it on a closed page throws, so we guard with a flag.
   */
  private async injectInitScript(): Promise<void> {
    if (this.initScriptInjected) return;
    try {
      await this.page.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      });
      this.initScriptInjected = true;
    } catch {
      // Page closed or context disposed — skip gracefully
    }
  }

  /**
   * Navigate to a URL and wait for DOMContentLoaded.
   * Uses system Chrome (channel: 'chrome') whose real TLS fingerprint
   * passes AccuWeather's WAF — bundled Chromium is blocked at protocol level.
   */
  async goto(url: string): Promise<void> {
    await this.injectInitScript();
    await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });

    // AccuWeather sometimes redirects with an unsubstituted template variable
    // e.g. ?page=%7Bpage%7D  (%7B = '{', %7D = '}')
    // Strip those parameters and reload to get a clean page.
    const finalUrl = this.page.url();
    if (finalUrl.includes('%7B') || finalUrl.includes('%7D')) {
      const cleanUrl = finalUrl.split('?')[0];
      logger.info(`[BasePage] Cleaning template URL → ${cleanUrl}`);
      await this.page.goto(cleanUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    }
  }

  /**
   * Dismiss the OneTrust / cookie consent banner if present.
   */
  async dismissCookieBanner(): Promise<void> {
    const btn = this.page.locator('#onetrust-accept-btn-handler').first();
    if (await btn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await btn.click();
      await this.page.waitForTimeout(600);
      logger.info('[BasePage] Cookie banner dismissed.');
    }
  }

  /**
   * Close any modal overlay that might block clicks.
   */
  async dismissModals(): Promise<void> {
    const selectors = [
      'button[aria-label="Close"]',
      'button[aria-label="close"]',
      '[data-qa="modal-close"]',
      '.close-icon',
    ];
    for (const sel of selectors) {
      const btn = this.page.locator(sel).first();
      if (await btn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await btn.click().catch(() => {});
        await this.page.waitForTimeout(300);
      }
    }
  }

  /**
   * Wait for a selector to appear, log a warning instead of throwing
   * if not found within the timeout.
   */
  async waitForVisible(selector: string, timeout = 20_000): Promise<boolean> {
    try {
      await this.page.waitForSelector(selector, { state: 'visible', timeout });
      return true;
    } catch {
      logger.warn(`[BasePage] Element not visible within ${timeout}ms: ${selector}`);
      return false;
    }
  }

  /** Scroll element into view. */
  async scrollIntoView(locator: Locator): Promise<void> {
    await locator.scrollIntoViewIfNeeded({ timeout: 10_000 }).catch(() => {});
  }

  /** Extract the first integer from a string, e.g. "88°F" → 88, "70%" → 70. */
  extractInt(text: string): number {
    const m = /-?\d+/.exec(text);
    return m ? Number.parseInt(m[0], 10) : Number.NaN;
  }

  /** Safely read text from a locator without throwing. */
  async safeText(locator: Locator, timeout = 5000): Promise<string> {
    try {
      return (await locator.textContent({ timeout }))?.trim() ?? '';
    } catch {
      return '';
    }
  }

  /** Courtesy delay (rate-limit friendliness). */
  async delay(ms: number): Promise<void> {
    await this.page.waitForTimeout(ms);
  }

  /**
   * Detect whether the current page displays temperatures in °F or °C.
   * Scans visible temperature elements for explicit unit markers.
   * Falls back to 'C' (metric), which AccuWeather uses for non-US locales.
   */
  async detectSiteTemperatureUnit(): Promise<'F' | 'C'> {
    try {
      const body = await this.page.textContent('body') ?? '';
      if (/\d+°F/i.test(body)) return 'F';
      if (/\d+°C/i.test(body)) return 'C';
    } catch { /* page not ready */ }
    return 'C'; // AccuWeather default for metric regions (e.g. Vietnam)
  }

  /** Try multiple CSS selectors in priority order, return the first matching text. */
  async findText(selectors: string[], container: Locator | Page = this.page, timeout = 4000): Promise<string> {
    for (const sel of selectors) {
      try {
        const el = 'locator' in container
          ? container.locator(sel).first()
          : (container as Locator).locator(sel).first();
        if (await el.isVisible({ timeout }).catch(() => false)) {
          const text = await this.safeText(el, timeout);
          if (text) return text;
        }
      } catch { /* try next */ }
    }
    return '';
  }
}
