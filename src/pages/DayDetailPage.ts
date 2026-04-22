import { type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import type { DayPeriodData, TemperatureReading } from '../types/weather';
import { buildTemperatureReading, convertCtoF, convertFtoC } from '../utils/temperatureConverter';
import { TEMP_CONVERSION_TOLERANCE } from '../config/config';
import { logger } from '../utils/logger';

const HALF_DAY_CONTAINER_SELECTORS = [
  '[data-qa="half-day-card"]',
  '.half-day-card',
  '.daily-forecast-card',
] as const;
const HALF_DAY_CONTAINER_SELECTOR = HALF_DAY_CONTAINER_SELECTORS.join(', ');

const PERIOD_TITLE_SELECTORS = [
  '[data-qa="period-title"]',
  '.half-day-card-header .title',
  'h2.title',
  '.header-title',
] as const;
const PERIOD_TITLE_SELECTOR = PERIOD_TITLE_SELECTORS.join(', ');

const HIGH_TEMP_SELECTORS = [
  '[data-qa="high-temp"]',
  '.temp',
  '.temperature',
  '.hi',
  '.high',
  '.temperature-hi',
] as const;
const HIGH_TEMP_SELECTOR = HIGH_TEMP_SELECTORS.join(', ');

const LOW_TEMP_SELECTORS = [
  '[data-qa="low-temp"]',
  '.temp',
  '.temperature',
  '.lo',
  '.low',
  '.temperature-lo',
] as const;
const LOW_TEMP_SELECTOR = LOW_TEMP_SELECTORS.join(', ');

const PHRASE_SELECTORS = [
  '[data-qa="phrase"]',
  '.phrase',
  'p.phrase',
  '.weather-phrase',
] as const;
const PHRASE_SELECTOR = PHRASE_SELECTORS.join(', ');

const DETAIL_LIST_SELECTORS = [
  '[data-qa="detail-list"]',
  '.detail-list',
  '.module-list',
] as const;
const DETAIL_LIST_SELECTOR = DETAIL_LIST_SELECTORS.join(', ');

const DETAIL_ITEM_SELECTORS = [
  '[data-qa="detail-item"]',
  '.detail-item',
] as const;
const DETAIL_ITEM_SELECTOR = DETAIL_ITEM_SELECTORS.join(', ');

const DETAIL_LABEL_SELECTORS = [
  '[data-qa="detail-label"]',
  '.label',
  'span.label',
] as const;
const DETAIL_LABEL_SELECTOR = DETAIL_LABEL_SELECTORS.join(', ');

const DETAIL_VALUE_SELECTORS = [
  '[data-qa="detail-value"]',
  '.value',
  'span.value',
] as const;
const DETAIL_VALUE_SELECTOR = DETAIL_VALUE_SELECTORS.join(', ');

export class DayDetailPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async openDayDetail(url: string): Promise<void> {
    await this.goto(url);
    await this.dismissCookieBanner();
    await this.dismissModals();
  }

  private parseTempText(text: string): number {
    const m = /-?\d+/.exec(text);
    return m ? Number.parseInt(m[0], 10) : Number.NaN;
  }

  private async readDetailItems(cardIndex: number): Promise<Record<string, string>> {
    const map: Record<string, string> = {};

    const card = this.page.locator(HALF_DAY_CONTAINER_SELECTOR).nth(cardIndex);
    let items = card.locator(DETAIL_ITEM_SELECTOR);
    let count = await items.count();

    if (count === 0) {
      const detailLists = this.page.locator(DETAIL_LIST_SELECTOR);
      const listCount = await detailLists.count();
      if (listCount > cardIndex) {
        items = detailLists.nth(cardIndex).locator(DETAIL_ITEM_SELECTOR);
        count = await items.count();
      }
    }

    for (let i = 0; i < count; i++) {
      const item = items.nth(i);
      const label = (await this.safeText(item.locator(DETAIL_LABEL_SELECTOR).first())).replaceAll(/[®:]/g, '').trim();
      const value = (await this.safeText(item.locator(DETAIL_VALUE_SELECTOR).first())).trim();
      if (label) map[label] = value;
    }

    return map;
  }

  async extractPeriod(cardIndex: number, siteUnit: 'F' | 'C' = 'C'): Promise<DayPeriodData> {
    const card = this.page.locator(HALF_DAY_CONTAINER_SELECTOR).nth(cardIndex);
    const cardVisible = await card.isVisible({ timeout: 10_000 }).catch(() => false);

    if (!cardVisible) {
      const period: 'Day' | 'Night' = cardIndex === 0 ? 'Day' : 'Night';
      logger.warn(`[DayDetailPage] Half-day card #${cardIndex} not visible — returning empty ${period} data`);
      return this.emptyPeriod(period);
    }

    const periodTitleEl = card.locator(PERIOD_TITLE_SELECTOR).first();
    const periodTitleText = await this.safeText(periodTitleEl);
    const period: 'Day' | 'Night' = /night/i.test(periodTitleText) ? 'Night' : 'Day';
    const label = period === 'Day' ? 'Afternoon' : 'Overnight';

    const tempSel = period === 'Day' ? HIGH_TEMP_SELECTOR : LOW_TEMP_SELECTOR;
    const tempEl = card.locator(tempSel).first();
    let tempText = await this.safeText(tempEl, 3000);

    if (!tempText || !/-?\d+/.test(tempText)) {
      const cardText = await card.textContent().catch(() => '') ?? '';
      const m = /(?:^|\s)(-?\d{1,3})°/.exec(cardText);
      if (m) tempText = `${m[1]}°`;
    }

    const rawTemp = this.parseTempText(tempText);

    const fahrenheit = siteUnit === 'C'
      ? Math.round(convertCtoF(rawTemp) * 10) / 10
      : rawTemp;
    const celsius = siteUnit === 'C' ? rawTemp : Math.round(convertFtoC(rawTemp) * 10) / 10;
    const tempReading: TemperatureReading = buildTemperatureReading(fahrenheit, celsius, TEMP_CONVERSION_TOLERANCE);

    const phraseEl = card.locator(PHRASE_SELECTOR).first();
    const weatherCondition = await this.safeText(phraseEl);

    const details = await this.readDetailItems(cardIndex);

    const realFeelEntry = Object.entries(details).find(([k]) => k.toLowerCase().startsWith('realfeel'));
    const realFeelText = realFeelEntry
      ? `RealFeel® ${realFeelEntry[1]}`
      : await this.extractRealFeelFallback(card);
    const realFeelValue = this.parseTempText(realFeelText);

    const humidityEntry = Object.entries(details).find(([k]) => k.toLowerCase().includes('humidity'));
    const humidityText = humidityEntry ? humidityEntry[1] : await this.extractHumidityFallback(card, cardIndex);
    const humidityMatch = /(\d+)%/.exec(humidityText);
    const humidityValue = humidityMatch ? Number.parseInt(humidityMatch[1], 10) : Number.NaN;

    return {
      period,
      label,
      temperature: tempReading,
      weatherCondition,
      realFeel: realFeelText || 'N/A',
      realFeelValue,
      humidity: humidityText || 'N/A',
      humidityValue,
    };
  }

  private async extractRealFeelFallback(card: import('@playwright/test').Locator): Promise<string> {
    const text = await card.textContent() ?? '';
    const m = /RealFeel[®\s]*(-?\d+)°?/i.exec(text);
    return m ? `RealFeel® ${m[1]}°` : 'N/A';
  }

  private async extractHumidityFallback(
    card: import('@playwright/test').Locator,
    cardIndex?: number
  ): Promise<string> {
    const cardText = await card.textContent().catch(() => '') ?? '';
    const cardMatch = /Humidity\D*(\d+)%/i.exec(cardText);
    if (cardMatch) return `${cardMatch[1]}%`;

    if (cardIndex !== undefined) {
      const detailLists = this.page.locator(DETAIL_LIST_SELECTOR);
      const listCount = await detailLists.count().catch(() => 0);
      if (listCount > cardIndex) {
        const listText = await detailLists.nth(cardIndex).textContent().catch(() => '') ?? '';
        const listMatch = /Humidity\D*(\d+)%/i.exec(listText);
        if (listMatch) return `${listMatch[1]}%`;
      }
    }

    const pageText = await this.page.textContent('body').catch(() => '') ?? '';
    const allMatches = [...pageText.matchAll(/Humidity\D*(\d+)%/gi)];
    const idx = cardIndex ?? 0;
    if (allMatches[idx]) return `${allMatches[idx][1]}%`;

    return 'N/A';
  }

  private emptyPeriod(period: 'Day' | 'Night'): DayPeriodData {
    return {
      period,
      label: period === 'Day' ? 'Afternoon' : 'Overnight',
      temperature: buildTemperatureReading(Number.NaN),
      weatherCondition: '',
      realFeel: 'N/A',
      realFeelValue: Number.NaN,
      humidity: 'N/A',
      humidityValue: Number.NaN,
    };
  }

  async extractBothPeriods(): Promise<[DayPeriodData, DayPeriodData]> {
    await this.waitForVisible(HALF_DAY_CONTAINER_SELECTOR, 20_000);

    const siteUnit = await this.detectSiteTemperatureUnit();

    const day = await this.extractPeriod(0, siteUnit);
    const night = await this.extractPeriod(1, siteUnit);

    return [day, night];
  }
}
