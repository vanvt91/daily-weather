import { type Page, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { scrapeConfig, ACCUWEATHER_BASE_URL } from '../config/config';
import { logger } from '../utils/logger';

export interface DayCardSummary {
  dayIndex: number;        // 1-based
  dateText: string;        // e.g. "Thursday, November 8"
  dayOfWeek: string;       // e.g. "Thursday"  (from dow abbrev "Thu" → full)
  monthDay: string;        // e.g. "November 8"
  highTempText: string;    // e.g. "88°"
  lowTempText: string;     // e.g. "75°"
  phraseText: string;      // e.g. "Mostly Cloudy"
  detailUrl: string;       // URL to click for full day detail
}

// Map abbreviated day-of-week to full name
const DOW_MAP: Record<string, string> = {
  Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday',
  Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday',
};

/**
 * Selector fallback policy (interview-friendly):
 * 1) data-qa/test attributes (most stable)
 * 2) semantic class/DOM structure
 * 3) text-based selectors (least stable, last resort)
 */
const DAILY_TAB_SELECTORS = [
  // 1) stable test attribute
  'a[data-qa="daily-nav"]',
  // 2) semantic URL patterns
  'a[href*="daily-weather-forecast"]',
  'a[href*="10-day-weather-forecast"]',
  // 3) text-based fallback
  '.subnav a:has-text("Daily")',
  'nav a:has-text("Daily")',
] as const;

const DATE_RANGE_HEADER_SELECTORS = [
  // 1) stable test attribute
  '[data-qa="date-range-header"]',
  // 2) semantic structure/class
  'h2.date-range',
  '.subnav-pagination',
  '.content-module-header h2',
  '.daily-wrapper > h2',
  '.page-header h2',
  // 3) generic text container fallback
  'h1.page-title',
] as const;

const DAY_CARD_SELECTORS = [
  '[data-qa="daily-list-item"]',
  'a.daily-list-item',
  '.daily-list-item',
  '.daily-forecast-card',
  '[data-title].daily-list-item',
] as const;

const DAY_CARD_DOW_SELECTORS = [
  '[data-qa="day-of-week"]',
  '.dow',
  '.date-info .dow',
] as const;

const DAY_CARD_DATE_SELECTORS = [
  '[data-qa="day-date"]',
  '.date',
  '.date-info .date',
  'p.date',
] as const;

const DAY_CARD_HIGH_TEMP_SELECTORS = [
  '[data-qa="high-temp"]',
  '.temp-hi',
  '.high',
  'p.high',
  '.temp-info .high',
] as const;

const DAY_CARD_LOW_TEMP_SELECTORS = [
  '[data-qa="low-temp"]',
  '.temp-lo',
  '.low',
  'p.low',
  '.temp-info .low',
] as const;

const DAY_CARD_PHRASE_SELECTORS = [
  '[data-qa="phrase"]',
  '.phrase',
  'p.phrase',
] as const;

const DAILY_TAB_SELECTOR = DAILY_TAB_SELECTORS.join(', ');

export class DailyForecastPage extends BasePage {

  constructor(page: Page) {
    super(page);
  }

  /**
   * Step 3 — Click the "Daily" tab on the city page to load the 30-day list.
   */
  async clickDailyTab(): Promise<void> {
    // If we're already on a daily/10-day forecast page (e.g. navigated directly), skip.
    if (/(daily|10-day)-weather-forecast/.test(this.page.url())) {
      logger.info(`[DailyForecastPage] Already on daily page: ${this.page.url()}`);
      return;
    }

    logger.info('[DailyForecastPage] Looking for "Daily" navigation tab...');
    const dailyTab = this.page.locator(DAILY_TAB_SELECTOR).first();
    const visible = await dailyTab.isVisible({ timeout: 10_000 }).catch(() => false);

    if (!visible) {
      throw new Error(
        `"Daily" tab not found on page ${this.page.url()}. Tried: ${DAILY_TAB_SELECTOR}`
      );
    }

    const href = await dailyTab.getAttribute('href');
    logger.info(`[DailyForecastPage] Clicking Daily tab → ${href}`);
    await dailyTab.click();

    await this.page.waitForURL(/(daily|10-day)-weather-forecast/, { timeout: 30_000 });
    await this.dismissCookieBanner();
    await this.dismissModals();
    logger.info(`[DailyForecastPage] Daily page loaded: ${this.page.url()}`);
  }

  /**
   * Read the date range header from the top of the daily forecast page.
   * e.g. "November 8 - December 22"
   */
  async getDateRangeText(): Promise<string> {
    for (const sel of DATE_RANGE_HEADER_SELECTORS) {
      const el = this.page.locator(sel).first();
      if (await el.isVisible({ timeout: 3000 }).catch(() => false)) {
        const text = await this.safeText(el);
        if (text && /[A-Z][a-z]+ \d/.test(text)) return text;
      }
    }

    // Fallback: scan body text for "Month DD - Month DD" pattern
    const body = await this.page.textContent('body') ?? '';
    const match = /([A-Z][a-z]+ \d{1,2})\s*[-–]\s*([A-Z][a-z]+ \d{1,2})/.exec(body);
    return match ? `${match[1]} - ${match[2]}` : 'Date range not found';
  }

  /**
   * Collect all day-card elements visible on the 30-day list page.
   * Returns an array of Locators, one per day card.
   */
  async getDayCardLocators(): Promise<Locator[]> {
    // Scroll through the page to trigger lazy loading (runs in browser context)
    await this.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await this.delay(800);
    await this.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await this.delay(800);
    await this.page.evaluate(() => window.scrollTo(0, 0));

    for (const sel of DAY_CARD_SELECTORS) {
      const cards = this.page.locator(sel);
      const count = await cards.count();
      if (count > 0) {
        logger.info(`[DailyForecastPage] Found ${count} day cards using: ${sel}`);
        return Array.from({ length: count }, (_, i) => cards.nth(i));
      }
    }

    logger.warn('[DailyForecastPage] No day cards found with standard selectors.');
    return [];
  }

  /**
   * Extract summary data from a single day card on the 30-day list.
   */
  async extractCardSummary(card: Locator, dayIndex: number): Promise<DayCardSummary> {
    // Day-of-week abbreviation (e.g. "Thu")
    const dowText = await this.findText(
      [...DAY_CARD_DOW_SELECTORS],
      card
    );

    // Month-day (e.g. "Nov 8")
    const dateText = await this.findText(
      [...DAY_CARD_DATE_SELECTORS],
      card
    );

    // High temp
    const highText = await this.findText(
      [...DAY_CARD_HIGH_TEMP_SELECTORS],
      card
    );

    // Low temp
    const lowText = await this.findText(
      [...DAY_CARD_LOW_TEMP_SELECTORS],
      card
    );

    // Weather phrase
    const phraseText = await this.findText(
      [...DAY_CARD_PHRASE_SELECTORS],
      card
    );

    // Compose full date string — built after expansion, so we use expandedDate below
    const fullDow = DOW_MAP[dowText] ?? dowText;

    // Strip any leading DOW abbreviation that the .date selector may include
    // e.g. "Fri 4/17" or "Fri\n4/17" → "4/17"
    const strippedDate = dateText.replace(/^[A-Z][a-z]{2}\s+/, '').trim();

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const monthMap: Record<string, string> = {
      Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April',
      May: 'May', Jun: 'June', Jul: 'July', Aug: 'August',
      Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December',
    };

    // Try "Mon DD" abbreviation format first (e.g. "Nov 8" → "November 8")
    let expandedDate = strippedDate.replace(
      /^([A-Z][a-z]{2}) (\d+)$/,
      (_, mon, day) => `${monthMap[mon] ?? mon} ${day}`
    );

    // Handle "M/D" or "MM/DD" numeric format (e.g. "4/17" → "April 17")
    if (expandedDate === strippedDate) {
      const slashMatch = /^(\d{1,2})\/(\d{1,2})$/.exec(strippedDate);
      if (slashMatch) {
        const monthIdx = Number.parseInt(slashMatch[1], 10) - 1;
        if (monthIdx >= 0 && monthIdx < 12) {
          expandedDate = `${monthNames[monthIdx]} ${slashMatch[2]}`;
        }
      }
    }

    // Compose full date text: "Friday, April 17"
    const fullDate = [fullDow, expandedDate || strippedDate].filter(Boolean).join(', ');

    // Link to the full day detail page.
    // The card itself may be an <a> element (AccuWeather 10-day list),
    // so try the card's own href first, then look for a child <a>.
    const cardHref = await card.getAttribute('href').catch(() => null);
    const childHref = cardHref ?? await card.locator('a').first().getAttribute('href').catch(() => null);
    const rawUrl = childHref
      ? childHref.startsWith('http')
        ? childHref
        : `${ACCUWEATHER_BASE_URL}${childHref}`
      : this.page.url();

    // AccuWeather uses special URLs for today/tomorrow that lack full detail data.
    // Normalise them to the ?day=N format so all days use the same page structure.
    const { cityCountry, citySlug, cityLocationId } = scrapeConfig;
    const dayBase = `${ACCUWEATHER_BASE_URL}/en/${cityCountry}/${citySlug}/${cityLocationId}/daily-weather-forecast/${cityLocationId}`;
    const detailUrl = /weather-today/.test(rawUrl)
      ? `${dayBase}?day=1`
      : /weather-tomorrow/.test(rawUrl)
        ? `${dayBase}?day=2`
        : rawUrl;

    return {
      dayIndex,
      dateText: fullDate || `Day ${dayIndex}`,
      dayOfWeek: fullDow,
      monthDay: expandedDate || strippedDate,
      highTempText: highText,
      lowTempText: lowText,
      phraseText,
      detailUrl,
    };
  }

  /**
   * Collect summaries for all day cards on a single page.
   */
  async getAllCardSummaries(): Promise<DayCardSummary[]> {
    const cards = await this.getDayCardLocators();
    const summaries: DayCardSummary[] = [];

    for (let i = 0; i < cards.length; i++) {
      await this.scrollIntoView(cards[i]);
      const summary = await this.extractCardSummary(cards[i], i + 1);
      summaries.push(summary);
    }

    return summaries;
  }

  /**
   * Scrape multiple paginated pages of the daily forecast list.
   *
   * AccuWeather free tier shows 10-15 days on the first page; the extended
   * view at `?page=2` and `?page=3` may expose additional days (typically
   * days 16-25 and 26-45). If a subsequent page returns no new dates — or
   * errors out / is gated behind premium — we stop early and return what
   * we have.
   *
   * Dedupes by `monthDay` (e.g. "April 18") so reloads of the same page
   * don't produce duplicate entries.
   */
  async getAllCardSummariesPaginated(maxPages = 3): Promise<DayCardSummary[]> {
    const all: DayCardSummary[] = [];
    const seen = new Set<string>();
    const baseUrl = this.page.url().split('?')[0];

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      if (pageNum > 1) {
        const targetUrl = `${baseUrl}?page=${pageNum}`;
        logger.info(`[DailyForecastPage] Trying pagination: ${targetUrl}`);
        try {
          await this.goto(targetUrl);
          await this.dismissCookieBanner();
          await this.dismissModals();
        } catch (err) {
          logger.warn(`[DailyForecastPage] Failed to load page ${pageNum}: ${String(err)}`);
          break;
        }
      }

      const pageSummaries = await this.getAllCardSummaries();
      const beforeCount = all.length;

      for (const s of pageSummaries) {
        const key = s.monthDay || s.dateText;
        if (!seen.has(key)) {
          seen.add(key);
          all.push({ ...s, dayIndex: all.length + 1 });
        }
      }

      const added = all.length - beforeCount;
      logger.info(`[DailyForecastPage] Page ${pageNum}: +${added} new days (total ${all.length})`);

      // If a paginated request didn't yield any new dates, don't bother trying further pages.
      if (pageNum > 1 && added === 0) {
        logger.info(`[DailyForecastPage] No new days on page ${pageNum}; stopping pagination`);
        break;
      }
    }

    return all;
  }

  /**
   * Return the current page URL (for record-keeping).
   */
  currentUrl(): string {
    return this.page.url();
  }
}
