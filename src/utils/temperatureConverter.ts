import type { TemperatureReading, ValidationFailure } from '../types/weather';

/**
 * Convert Fahrenheit to Celsius.
 * Formula: C = (F - 32) × 5/9
 */
export function convertFtoC(fahrenheit: number): number {
  if (isNaN(fahrenheit)) return NaN;
  return (fahrenheit - 32) * (5 / 9);
}

/**
 * Convert Celsius to Fahrenheit.
 * Formula: F = C × 9/5 + 32
 */
export function convertCtoF(celsius: number): number {
  if (isNaN(celsius)) return NaN;
  return celsius * (9 / 5) + 32;
}

/**
 * Round Celsius to 1 decimal place (AccuWeather's precision).
 */
export function roundCelsius(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Validate that a Fahrenheit value converts correctly to a given Celsius value.
 * AccuWeather displays rounded values, so a tolerance of ±1°C is allowed.
 */
export function validateFtoC(
  fahrenheit: number,
  displayedCelsius: number,
  toleranceCelsius = 1
): boolean {
  if (isNaN(fahrenheit)) return false;
  const converted = convertFtoC(fahrenheit);
  return Math.abs(converted - displayedCelsius) <= toleranceCelsius;
}

/**
 * Build a TemperatureReading object from a Fahrenheit value.
 * If scrapedCelsius is provided, validates it against the conversion.
 * If not provided, uses the computed conversion value.
 */
export function buildTemperatureReading(
  fahrenheit: number,
  scrapedCelsius?: number,
  tolerance = 1
): TemperatureReading {
  const celsiusConverted = isNaN(fahrenheit) ? NaN : roundCelsius(convertFtoC(fahrenheit));
  const celsius = scrapedCelsius !== undefined ? scrapedCelsius : celsiusConverted;

  return {
    fahrenheit,
    celsius,
    celsiusConverted,
    conversionValid: scrapedCelsius !== undefined
      ? validateFtoC(fahrenheit, scrapedCelsius, tolerance)
      : !isNaN(fahrenheit),
    unit: 'F',
  };
}

/**
 * Format temperature for display.
 */
export function formatTemp(reading: TemperatureReading): string {
  const f = isNaN(reading.fahrenheit) ? 'N/A' : `${reading.fahrenheit}°F`;
  const c = isNaN(reading.celsius) ? 'N/A' : `${reading.celsius}°C`;
  const converted = isNaN(reading.celsiusConverted) ? 'N/A' : `${reading.celsiusConverted}°C`;
  const valid = reading.conversionValid ? '✓' : '✗';
  return `${f} (${c} | converted: ${converted} ${valid})`;
}

/**
 * Validate all temperature readings in a set of entries.
 * Returns a list of failures.
 */
export function validateTemperatures(
  entries: Array<{
    dayIndex: number;
    dateText: string;
    day: { period: 'Day' | 'Night'; temperature: TemperatureReading };
    night: { period: 'Day' | 'Night'; temperature: TemperatureReading };
  }>
): ValidationFailure[] {
  const failures: ValidationFailure[] = [];

  for (const entry of entries) {
    // Validate day temperature
    if (!isNaN(entry.day.temperature.fahrenheit) && !entry.day.temperature.conversionValid) {
      failures.push({
        dayIndex: entry.dayIndex,
        dateText: entry.dateText,
        period: 'Day',
        field: 'temperature',
        expected: entry.day.temperature.celsiusConverted,
        actual: entry.day.temperature.celsius,
        message: `Day temp ${entry.day.temperature.fahrenheit}°F → expected ${entry.day.temperature.celsiusConverted}°C, got ${entry.day.temperature.celsius}°C`,
      });
    }

    // Validate night temperature
    if (!isNaN(entry.night.temperature.fahrenheit) && !entry.night.temperature.conversionValid) {
      failures.push({
        dayIndex: entry.dayIndex,
        dateText: entry.dateText,
        period: 'Night',
        field: 'temperature',
        expected: entry.night.temperature.celsiusConverted,
        actual: entry.night.temperature.celsius,
        message: `Night temp ${entry.night.temperature.fahrenheit}°F → expected ${entry.night.temperature.celsiusConverted}°C, got ${entry.night.temperature.celsius}°C`,
      });
    }
  }

  return failures;
}
