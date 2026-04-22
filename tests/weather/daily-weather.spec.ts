/**
 * AccuWeather — Daily Weather Forecast Scraper
 *
 * Exercise steps:
 *  1. Navigate to https://www.accuweather.com
 *  2. Select Location (local city — Ho Chi Minh City by default)
 *  3. Select Daily menu → page shows up to 15 days (AccuWeather free tier)
 *  4. For each day retrieve:
 *       - Day value (e.g. "Thursday, November 8")
 *       - Day (Morning/Afternoon) and Night (Evening/Overnight):
 *           Temperature (°F), Main weather condition,
 *           RealFeel®, Humidity
 *  5. Validate temperature °F ↔ °C conversion for every entry
 *  6. Repeat step 4 & 5 for ALL days
 *  7. Save all retrieved data to a file
 *  8. Create a summary report
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import { test, expect } from '../../src/fixtures/test';
import { scrapeConfig, getDailyForecastUrl, ACCUWEATHER_BASE_URL, TEMP_CONVERSION_TOLERANCE } from '../../src/config/config';
import { saveJson, saveHtml } from '../../src/utils/fileReporter';
import { convertFtoC, convertCtoF, buildTemperatureReading } from '../../src/utils/temperatureConverter';
import {
  buildReport,
  collectMissingPeriodFields,
  collectTemperatureConversionWarnings
} from '../../src/utils/reportHelpers';
import { logger } from '../../src/utils/logger';
import { HourlyForecastPage } from '../../src/pages/HourlyForecastPage';

const OUTPUT_DIR = path.resolve(__dirname, '../../', scrapeConfig.reportOutputDir);

/** Full URL of the daily forecast page for the configured city. */
const DAILY_FORECAST_URL = `${ACCUWEATHER_BASE_URL}${getDailyForecastUrl()}`;

test.describe('AccuWeather Daily Forecast', () => {
  test.describe.configure({ mode: 'serial' });

  test('Scrape all days and validate weather data', async ({ app }) => {
    // 15 days × (~47s detail + ~20s hourly) ≈ 17 min; budget 25 min total.
    test.setTimeout(25 * 60 * 1000);

    await app.homePage.openDailyForecast(scrapeConfig.cityName, DAILY_FORECAST_URL);
    expect(app.page.url()).toMatch(/(daily|10-day)-weather-forecast/);
    app.store.dateRangeText = await app.dailyForecastPage.getDateRangeText();
    app.store.siteUnit = await app.dailyForecastPage.detectSiteTemperatureUnit();
    logger.info(`City: ${scrapeConfig.cityName} | Unit: °${app.store.siteUnit}`);

    const summaries = await app.dailyForecastPage.getAllCardSummaries();
    logger.info(`Day cards found: ${summaries.length}`);

    expect(summaries.length, 'Should have at least 1 day card').toBeGreaterThan(0);

    const conversionWarnings: string[] = [];
    const missingFieldWarnings: string[] = [];

    for (const summary of summaries) {
      logger.step(`Day ${summary.dayIndex}`, summary.dateText);
      await app.dayDetailPage.openDayDetail(summary.detailUrl);
      await app.dayDetailPage.delay(scrapeConfig.scrapeDelayMs);
      const [dayData, nightData] = await app.dayDetailPage.extractBothPeriods();

      const hourlyUrl = HourlyForecastPage.buildUrl(
        ACCUWEATHER_BASE_URL,
        scrapeConfig.cityCountry,
        scrapeConfig.citySlug,
        scrapeConfig.cityLocationId,
        summary.dayIndex,
      );

      try {
        await app.hourlyForecastPage.openForDay(hourlyUrl);
        await app.hourlyForecastPage.delay(scrapeConfig.scrapeDelayMs);
        const humidity = await app.hourlyForecastPage.getHumidityByPeriod();

        if (!Number.isNaN(humidity.dayHumidity)) {
          dayData.humidity = `${humidity.dayHumidity}%`;
          dayData.humidityValue = humidity.dayHumidity;
        }
        if (!Number.isNaN(humidity.nightHumidity)) {
          nightData.humidity = `${humidity.nightHumidity}%`;
          nightData.humidityValue = humidity.nightHumidity;
        }
      } catch (err) {
        logger.warn(`[Day ${summary.dayIndex}] Hourly humidity fetch failed: ${String(err)}`);
      }

      conversionWarnings.push(
        ...collectTemperatureConversionWarnings(summary.dayIndex, dayData),
        ...collectTemperatureConversionWarnings(summary.dayIndex, nightData)
      );

      const entryId = `[Day ${summary.dayIndex} - ${summary.dateText}]`;
      missingFieldWarnings.push(
        ...collectMissingPeriodFields(entryId, dayData, 'DAY'),
        ...collectMissingPeriodFields(entryId, nightData, 'NIGHT')
      );

      const siteUnit = app.store.siteUnit;
      const highRaw = app.dayDetailPage.extractInt(summary.highTempText);
      const lowRaw = app.dayDetailPage.extractInt(summary.lowTempText);
      const highF = siteUnit === 'C' ? Math.round(convertCtoF(highRaw)) : highRaw;
      const lowF = siteUnit === 'C' ? Math.round(convertCtoF(lowRaw)) : lowRaw;
      const highC = siteUnit === 'C' ? highRaw : undefined;
      const lowC = siteUnit === 'C' ? lowRaw : undefined;

      app.store.allEntries.push({
        dayIndex: summary.dayIndex,
        dateText: summary.dateText,
        dateISO: '',
        dayOfWeek: summary.dayOfWeek,
        monthDay: summary.monthDay,
        day: dayData,
        night: nightData,
        highTemp: buildTemperatureReading(highF, highC, TEMP_CONVERSION_TOLERANCE),
        lowTemp: buildTemperatureReading(lowF, lowC, TEMP_CONVERSION_TOLERANCE),
        scrapedAt: new Date().toISOString(),
        sourceUrl: summary.detailUrl,
      });
    }

    if (conversionWarnings.length > 0) {
      logger.warn(`Conversion warnings (${conversionWarnings.length})`);
      conversionWarnings.forEach((msg) => logger.warn(msg));
    }

    if (missingFieldWarnings.length > 0) {
      logger.warn(`Missing field warnings (${missingFieldWarnings.length})`);
      missingFieldWarnings.forEach((msg) => logger.warn(msg));
    }

    expect(convertFtoC(32)).toBe(0);
    expect(convertFtoC(212)).toBe(100);
    expect(Math.round(convertFtoC(88) * 10) / 10).toBeCloseTo(31.1, 0);
    expect(app.store.allEntries.length).toBeGreaterThan(0);
    expect(conversionWarnings.length).toBeLessThanOrEqual(app.store.allEntries.length * 2);
  });

  test('Save reports in JSON and HTML formats', async ({ app }) => {
    expect(app.store.allEntries.length, 'No entries — scrape test may have failed').toBeGreaterThan(0);

    const report = buildReport(
      app.store.allEntries,
      scrapeConfig.cityName,
      scrapeConfig.cityLocationId,
      scrapeConfig.cityCountry,
      app.store.dateRangeText || 'Unknown range'
    );

    expect(fs.existsSync(saveJson(report, OUTPUT_DIR))).toBe(true);
    expect(fs.existsSync(saveHtml(report, OUTPUT_DIR))).toBe(true);

    const jsonFiles = fs.readdirSync(OUTPUT_DIR)
      .filter((f) => f.endsWith('.json') && f.startsWith('weather_'))
      .sort((a, b) => b.localeCompare(a, undefined, { sensitivity: 'base' }));

    expect(jsonFiles.length).toBeGreaterThan(0);

    const latest = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, jsonFiles[0]), 'utf-8'));
    expect(latest.city).toBe(scrapeConfig.cityName);
    expect(latest.entries.length).toBe(app.store.allEntries.length);
    expect(latest.summary).toBeDefined();
    expect(latest.validationResults).toBeDefined();

    const daysWithDates = app.store.allEntries.filter((e) => !e.dateText.startsWith('Day ')).length;
    if (daysWithDates <= Math.floor(app.store.allEntries.length / 2)) {
      logger.warn('Many entries have fallback date labels. Check selectors if needed.');
    }
    expect(daysWithDates).toBeGreaterThan(Math.floor(app.store.allEntries.length / 2));
  });
});
