import * as dotenv from 'dotenv';
import * as path from 'node:path';
import type { ScrapeConfig } from '../types/weather';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const scrapeConfig: ScrapeConfig = {
  cityName: process.env.CITY_NAME || 'Ho Chi Minh City',
  cityLocationId: process.env.CITY_LOCATION_ID || '353981',
  cityCountry: process.env.CITY_COUNTRY || 'vn',
  citySlug: process.env.CITY_SLUG || 'ho-chi-minh-city',
  tempUnit: (process.env.TEMP_UNIT as 'F' | 'C') || 'F',
  reportOutputDir: process.env.REPORT_OUTPUT_DIR || 'reports',
  scrapeDelayMs: Number.parseInt(process.env.SCRAPE_DELAY_MS || '2000', 10),
};

export const getDailyForecastUrl = (): string => {
  const { cityCountry, citySlug, cityLocationId } = scrapeConfig;
  return `/en/${cityCountry}/${citySlug}/${cityLocationId}/daily-weather-forecast/${cityLocationId}`;
};

export const ACCUWEATHER_BASE_URL = 'https://www.accuweather.com';

// Temperature conversion tolerance: AccuWeather rounds values, allow ±1°C
export const TEMP_CONVERSION_TOLERANCE = 1;
