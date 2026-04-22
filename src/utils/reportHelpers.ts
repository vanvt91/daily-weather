import type { DailyWeatherEntry, WeatherReport, WeatherSummary, ValidationSummary } from '../types/weather';

export function collectMissingPeriodFields(
  id: string,
  period: DailyWeatherEntry['day'],
  label: string
): string[] {
  const issues: string[] = [];
  if (Number.isNaN(period.temperature.fahrenheit)) {
    issues.push(`${id} ${label} temperature (°F) not found`);
  }
  if (!period.weatherCondition) {
    issues.push(`${id} ${label} weather condition not found`);
  }
  if (!period.realFeel || period.realFeel === 'N/A') {
    issues.push(`${id} ${label} RealFeel® not found`);
  }
  if (!period.humidity || period.humidity === 'N/A') {
    issues.push(`${id} ${label} humidity not found`);
  }
  return issues;
}

export function collectTemperatureConversionWarnings(
  dayIndex: number,
  period: DailyWeatherEntry['day']
): string[] {
  const issues: string[] = [];
  const f = period.temperature.fahrenheit;
  if (Number.isNaN(f)) {
    return issues;
  }

  const expectedC = Math.round((f - 32) * 5 / 9 * 10) / 10;
  if (Math.abs(period.temperature.celsiusConverted - expectedC) > 1) {
    issues.push(
      `[Day ${dayIndex}] ${period.period}: ${f}°F -> expected ≈${expectedC}°C, got ${period.temperature.celsiusConverted}°C`
    );
  }
  return issues;
}

function avg(values: number[]): number {
  const valid = values.filter((v) => !Number.isNaN(v));
  if (valid.length === 0) return Number.NaN;
  return Math.round((valid.reduce((sum, v) => sum + v, 0) / valid.length) * 10) / 10;
}

function mostFrequent(values: string[]): string {
  const valid = values.filter(Boolean);
  if (valid.length === 0) return 'N/A';
  const counts: Record<string, number> = {};
  for (const value of valid) {
    counts[value] = (counts[value] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function toCelsius(fahrenheit: number): number {
  if (Number.isNaN(fahrenheit)) return Number.NaN;
  return Math.round(((fahrenheit - 32) * 5 / 9) * 10) / 10;
}

function buildSummary(entries: DailyWeatherEntry[]): WeatherSummary {
  const highFs = entries.map((e) => e.highTemp.fahrenheit);
  const lowFs = entries.map((e) => e.lowTemp.fahrenheit);
  const dayConditions = entries.map((e) => e.day.weatherCondition);
  const nightConditions = entries.map((e) => e.night.weatherCondition);
  const dayHumidity = entries.map((e) => e.day.humidityValue);
  const nightHumidity = entries.map((e) => e.night.humidityValue);

  const validHighFs = highFs.filter((v) => !Number.isNaN(v));
  const validLowFs = lowFs.filter((v) => !Number.isNaN(v));
  const maxHighF = validHighFs.length ? Math.max(...validHighFs) : Number.NaN;
  const minLowF = validLowFs.length ? Math.min(...validLowFs) : Number.NaN;
  const maxHighDay = entries.find((e) => e.highTemp.fahrenheit === maxHighF)?.dateText ?? 'N/A';
  const minLowDay = entries.find((e) => e.lowTemp.fahrenheit === minLowF)?.dateText ?? 'N/A';

  const breakdown: Record<string, number> = {};
  for (const condition of [...dayConditions, ...nightConditions].filter(Boolean)) {
    breakdown[condition] = (breakdown[condition] || 0) + 1;
  }

  const averageHighF = avg(highFs);
  const averageLowF = avg(lowFs);

  return {
    averageHighF,
    averageHighC: toCelsius(averageHighF),
    averageLowF,
    averageLowC: toCelsius(averageLowF),
    maxHighF,
    maxHighDay,
    minLowF,
    minLowDay,
    averageHumidityDay: avg(dayHumidity),
    averageHumidityNight: avg(nightHumidity),
    mostCommonDayCondition: mostFrequent(dayConditions),
    mostCommonNightCondition: mostFrequent(nightConditions),
    conditionBreakdown: breakdown,
  };
}

function buildValidationSummary(entries: DailyWeatherEntry[]): ValidationSummary {
  const failures = entries.flatMap((entry) => {
    const issues: ValidationSummary['failures'] = [];
    for (const period of [entry.day, entry.night]) {
      if (!period.temperature.conversionValid) {
        issues.push({
          dayIndex: entry.dayIndex,
          dateText: entry.dateText,
          period: period.period,
          field: 'temperature.conversion',
          expected: period.temperature.celsiusConverted,
          actual: toCelsius(period.temperature.fahrenheit),
          message: `${period.period} temperature conversion mismatch`,
        });
      }
    }
    return issues;
  });

  const totalChecks = entries.length * 2;
  return {
    totalChecks,
    passed: totalChecks - failures.length,
    failed: failures.length,
    failures,
  };
}

export function buildReport(
  entries: DailyWeatherEntry[],
  city: string,
  cityLocationId: string,
  country: string,
  dateRangeText: string
): WeatherReport {
  return {
    reportId: `weather_${city.replace(/\s+/g, '_')}_${Date.now()}`,
    city,
    cityLocationId,
    country,
    generatedAt: new Date().toISOString(),
    dateRangeText,
    totalDays: entries.length,
    entries,
    summary: buildSummary(entries),
    validationResults: buildValidationSummary(entries),
  };
}
