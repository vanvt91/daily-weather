import { type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { logger } from '../utils/logger';

export interface HumidityByPeriod {
  dayHumidity: number;      // Average for 06:00–17:59 (NaN if no data)
  nightHumidity: number;    // Average for 18:00–05:59 (NaN if no data)
  sampleCount: number;      // Total hourly samples used
}

const HOURLY_ROW_SELECTORS = [
  '[data-qa="hourly-item"]',
  '.accordion-item',
  '.hourly-list__list__item',
  '.hourly-card',
] as const;
const HOURLY_ROW_SELECTOR = HOURLY_ROW_SELECTORS.join(', ');

export class HourlyForecastPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  static buildUrl(
    baseUrl: string,
    cityCountry: string,
    citySlug: string,
    cityLocationId: string,
    day: number,
  ): string {
    return `${baseUrl}/en/${cityCountry}/${citySlug}/${cityLocationId}/hourly-weather-forecast/${cityLocationId}?day=${day}`;
  }

  async openForDay(url: string): Promise<void> {
    await this.goto(url);
    await this.dismissCookieBanner();
    await this.dismissModals();
  }

  async getHumidityByPeriod(): Promise<HumidityByPeriod> {
    const rows = this.page.locator(HOURLY_ROW_SELECTOR);
    const count = await rows.count();

    const entries: Array<{ hour24: number; humidity: number }> = [];

    for (let i = 0; i < count; i++) {
      const rowText = ((await rows.nth(i).textContent().catch(() => '')) ?? '').trim();
      if (!rowText) continue;

      const hourMatch = /\b(\d{1,2})\s*(AM|PM)\b/i.exec(rowText);
      if (!hourMatch) continue;

      const cleaned = rowText.replace(/Indoor\s+Humidity\s*\d{1,3}\s*%/gi, '');
      const humMatch = /Humidity\s*(\d{1,3})\s*%/i.exec(cleaned);
      if (!humMatch) continue;

      const hour12 = Number.parseInt(hourMatch[1], 10);
      const ampm = hourMatch[2].toUpperCase();
      const humidity = Number.parseInt(humMatch[1], 10);
      if (Number.isNaN(hour12) || Number.isNaN(humidity)) continue;

      const hour24 =
        ampm === 'AM'
          ? hour12 === 12 ? 0 : hour12
          : hour12 === 12 ? 12 : hour12 + 12;
      entries.push({ hour24, humidity });
    }

    logger.info(`[HourlyForecastPage] Extracted ${entries.length} humidity samples from ${count} rows`);

    const dayValues = entries.filter((e) => e.hour24 >= 6 && e.hour24 < 18).map((e) => e.humidity);
    const nightValues = entries.filter((e) => e.hour24 >= 18 || e.hour24 < 6).map((e) => e.humidity);

    const avg = (arr: number[]): number =>
      arr.length === 0 ? Number.NaN : Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);

    return {
      dayHumidity: avg(dayValues),
      nightHumidity: avg(nightValues),
      sampleCount: entries.length,
    };
  }
}
