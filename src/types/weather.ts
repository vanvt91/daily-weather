/**
 * Weather data types for AccuWeather daily forecast scraper
 */

export interface TemperatureReading {
  fahrenheit: number;
  celsius: number;
  celsiusConverted: number;  // Computed from fahrenheit
  conversionValid: boolean;  // Whether F→C conversion matches scraped C
  unit: 'F' | 'C';
}

export interface DayPeriodData {
  period: 'Day' | 'Night';
  label: string;           // e.g., "Morning", "Afternoon", "Evening", "Overnight"
  temperature: TemperatureReading;
  weatherCondition: string; // e.g., "Cloudy", "Sunny"
  realFeel: string;         // e.g., "RealFeel® 101°"
  realFeelValue: number;    // e.g., 101
  humidity: string;         // e.g., "70%"
  humidityValue: number;    // e.g., 70
  wind?: string;
  uvIndex?: string;
}

export interface DailyWeatherEntry {
  dayIndex: number;         // 1-based index (1 = today)
  dateText: string;         // e.g., "Thursday, November 8"
  dateISO: string;          // e.g., "2024-11-08"
  dayOfWeek: string;        // e.g., "Thursday"
  monthDay: string;         // e.g., "November 8"
  day: DayPeriodData;
  night: DayPeriodData;
  highTemp: TemperatureReading;
  lowTemp: TemperatureReading;
  scrapedAt: string;        // ISO timestamp
  sourceUrl: string;
}

export interface WeatherReport {
  reportId: string;
  city: string;
  cityLocationId: string;
  country: string;
  generatedAt: string;      // ISO timestamp
  dateRangeText: string;    // e.g., "November 8 - December 22"
  totalDays: number;
  entries: DailyWeatherEntry[];
  summary: WeatherSummary;
  validationResults: ValidationSummary;
}

export interface WeatherSummary {
  averageHighF: number;
  averageHighC: number;
  averageLowF: number;
  averageLowC: number;
  maxHighF: number;
  maxHighDay: string;
  minLowF: number;
  minLowDay: string;
  averageHumidityDay: number;
  averageHumidityNight: number;
  mostCommonDayCondition: string;
  mostCommonNightCondition: string;
  conditionBreakdown: Record<string, number>;
}

export interface ValidationSummary {
  totalChecks: number;
  passed: number;
  failed: number;
  failures: ValidationFailure[];
}

export interface ValidationFailure {
  dayIndex: number;
  dateText: string;
  period: 'Day' | 'Night';
  field: string;
  expected: string | number;
  actual: string | number;
  message: string;
}

export interface ScrapeConfig {
  cityName: string;
  cityLocationId: string;
  cityCountry: string;
  citySlug: string;
  tempUnit: 'F' | 'C';
  reportOutputDir: string;
  scrapeDelayMs: number;
}
