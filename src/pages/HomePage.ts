import { type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { logger } from '../utils/logger';

const SEARCH_INPUT_SELECTORS = [
  'input[data-qa="header-search-input"]',
  'input[placeholder*="Search for your location"]',
  'input[placeholder*="Search"]',
  'input[name="q"]',
  '.search-input input',
] as const;

const FIRST_AUTOCOMPLETE_ITEM_SELECTORS = [
  '[data-qa="auto-complete-item"]:first-of-type',
  '.search-results a:first-child',
  '.results-list a:first-child',
  'a[href*="current-weather"]:first-of-type',
] as const;

const SEARCH_INPUT_SELECTOR = SEARCH_INPUT_SELECTORS.join(', ');
const FIRST_AUTOCOMPLETE_ITEM_SELECTOR = FIRST_AUTOCOMPLETE_ITEM_SELECTORS.join(', ');

export class HomePage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async open(): Promise<void> {
    logger.info('[HomePage] Opening https://www.accuweather.com ...');
    await this.goto('https://www.accuweather.com');
    await this.dismissCookieBanner();
    await this.dismissModals();
    logger.info('[HomePage] Homepage loaded.');
  }

  async selectCity(cityName: string, directUrl: string): Promise<void> {
    logger.info(`[HomePage] Selecting city: "${cityName}"`);

    const searchInput = this.page.locator(SEARCH_INPUT_SELECTOR).first();
    const inputVisible = await searchInput.isVisible({ timeout: 8000 }).catch(() => false);

    if (inputVisible) {
      await searchInput.click();
      await searchInput.fill(cityName);
      await this.delay(2500);

      const firstAuto = this.page.locator(FIRST_AUTOCOMPLETE_ITEM_SELECTOR).first();
      if (await firstAuto.isVisible({ timeout: 4000 }).catch(() => false)) {
        const label = await this.safeText(firstAuto);
        logger.info(`[HomePage] Autocomplete: clicking "${label}"`);
        await firstAuto.click();
        await this.page.waitForLoadState('domcontentloaded', { timeout: 30_000 });
        await this.dismissCookieBanner();

        if (this.page.url().includes('/en/')) {
          logger.info(`[HomePage] City page via autocomplete: ${this.page.url()}`);
          return;
        }
      }
    }

    logger.info(`[HomePage] Navigating directly to daily forecast: ${directUrl}`);
    await this.goto(directUrl);
    await this.dismissCookieBanner();
    await this.dismissModals();
    logger.info(`[HomePage] Loaded: ${this.page.url()}`);
  }

  async openDailyForecast(cityName: string, dailyForecastUrl: string): Promise<void> {
    await this.open();
    await this.selectCity(cityName, dailyForecastUrl);
  }
}
