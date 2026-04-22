import * as fs from 'node:fs';
import * as path from 'node:path';
import type { WeatherReport, DailyWeatherEntry } from '../types/weather';
import { logger } from './logger';

/**
 * Ensure the output directory exists.
 */
export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Generate a filename-safe timestamp string.
 * e.g., "20241108_143022"
 */
export function getTimestamp(): string {
  const now = new Date();
  return now.toISOString().replace(/[:\-T]/g, '').slice(0, 15);
}

/**
 * Save the full WeatherReport as a JSON file.
 * Returns the file path.
 */
export function saveJson(report: WeatherReport, outputDir: string): string {
  ensureDir(outputDir);
  const filename = `weather_${getTimestamp()}.json`;
  const filePath = path.join(outputDir, filename);
  fs.writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf-8');
  logger.info(`[FileReporter] JSON saved: ${filePath}`);
  return filePath;
}

/**
 * Save the raw entries as a CSV file.
 * Returns the file path.
 */
export function saveCsv(entries: DailyWeatherEntry[], outputDir: string, city: string): string {
  ensureDir(outputDir);
  const filename = `weather_${getTimestamp()}.csv`;
  const filePath = path.join(outputDir, filename);

  const headers = [
    'Day Index',
    'Date',
    'Day of Week',
    'ISO Date',
    'Day Condition',
    'Day Temp (°F)',
    'Day Temp (°C converted)',
    'Day RealFeel',
    'Day Humidity',
    'Day Conversion Valid',
    'Night Condition',
    'Night Temp (°F)',
    'Night Temp (°C converted)',
    'Night RealFeel',
    'Night Humidity',
    'Night Conversion Valid',
    'High Temp (°F)',
    'High Temp (°C)',
    'Low Temp (°F)',
    'Low Temp (°C)',
    'Scraped At',
    'City',
  ];

  const rows = entries.map((e) => [
    e.dayIndex,
    e.dateText,
    e.dayOfWeek,
    e.dateISO,
    e.day.weatherCondition,
    Number.isNaN(e.day.temperature.fahrenheit) ? '' : e.day.temperature.fahrenheit,
    Number.isNaN(e.day.temperature.celsiusConverted) ? '' : e.day.temperature.celsiusConverted,
    e.day.realFeel,
    e.day.humidity,
    e.day.temperature.conversionValid ? 'PASS' : 'FAIL',
    e.night.weatherCondition,
    Number.isNaN(e.night.temperature.fahrenheit) ? '' : e.night.temperature.fahrenheit,
    Number.isNaN(e.night.temperature.celsiusConverted) ? '' : e.night.temperature.celsiusConverted,
    e.night.realFeel,
    e.night.humidity,
    e.night.temperature.conversionValid ? 'PASS' : 'FAIL',
    Number.isNaN(e.highTemp.fahrenheit) ? '' : e.highTemp.fahrenheit,
    Number.isNaN(e.highTemp.celsiusConverted) ? '' : e.highTemp.celsiusConverted,
    Number.isNaN(e.lowTemp.fahrenheit) ? '' : e.lowTemp.fahrenheit,
    Number.isNaN(e.lowTemp.celsiusConverted) ? '' : e.lowTemp.celsiusConverted,
    e.scrapedAt,
    city,
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map((row) =>
      row.map((cell) => {
        const str = String(cell ?? '');
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str;
      }).join(',')
    ),
  ].join('\n');

  fs.writeFileSync(filePath, csvContent, 'utf-8');
  logger.info(`[FileReporter] CSV saved: ${filePath}`);
  return filePath;
}

/**
 * Save a plain text summary of the weather data.
 * Returns the file path.
 */
export function saveTxt(report: WeatherReport, outputDir: string): string {
  ensureDir(outputDir);
  const filename = `weather_summary_${getTimestamp()}.txt`;
  const filePath = path.join(outputDir, filename);

  const lines: string[] = [
    '='.repeat(72),
    `  DAILY WEATHER REPORT — ${report.city.toUpperCase()}`,
    '='.repeat(72),
    `  Generated: ${new Date(report.generatedAt).toLocaleString()}`,
    `  Date Range: ${report.dateRangeText}`,
    `  Total Days: ${report.totalDays}`,
    `  Source: ${report.entries[0]?.sourceUrl || 'AccuWeather'}`,
    '',
    '='.repeat(72),
    '  TEMPERATURE SUMMARY',
    '='.repeat(72),
    `  Avg High: ${report.summary.averageHighF}°F / ${report.summary.averageHighC}°C`,
    `  Avg Low:  ${report.summary.averageLowF}°F / ${report.summary.averageLowC}°C`,
    `  Max High: ${report.summary.maxHighF}°F (${report.summary.maxHighDay})`,
    `  Min Low:  ${report.summary.minLowF}°F (${report.summary.minLowDay})`,
    `  Avg Day Humidity:   ${report.summary.averageHumidityDay}%`,
    `  Avg Night Humidity: ${report.summary.averageHumidityNight}%`,
    '',
    '='.repeat(72),
    '  CONDITION BREAKDOWN',
    '='.repeat(72),
    ...Object.entries(report.summary.conditionBreakdown)
      .sort(([, a], [, b]) => b - a)
      .map(([cond, count]) => `  ${cond}: ${count} day(s)`),
    '',
    '='.repeat(72),
    '  VALIDATION RESULTS',
    '='.repeat(72),
    `  Total Checks: ${report.validationResults.totalChecks}`,
    `  Passed:       ${report.validationResults.passed}`,
    `  Failed:       ${report.validationResults.failed}`,
    ...(report.validationResults.failures.length > 0
      ? [
          '',
          '  FAILURES:',
          ...report.validationResults.failures.map(
            (f) => `  - [Day ${f.dayIndex}] ${f.dateText} (${f.period}): ${f.message}`
          ),
        ]
      : ['  All temperature conversions PASSED.']),
    '',
    '='.repeat(72),
    '  DAILY DETAIL',
    '='.repeat(72),
    '',
    ...report.entries.flatMap((e) => [
      `  [${'0'.repeat(2 - String(e.dayIndex).length)}${e.dayIndex}] ${e.dateText}`,
      `        DAY   | ${e.day.weatherCondition || 'N/A'} | ${e.day.temperature.fahrenheit}°F (${e.day.temperature.celsiusConverted}°C) | ${e.day.realFeel} | Humidity: ${e.day.humidity}`,
      `        NIGHT | ${e.night.weatherCondition || 'N/A'} | ${e.night.temperature.fahrenheit}°F (${e.night.temperature.celsiusConverted}°C) | ${e.night.realFeel} | Humidity: ${e.night.humidity}`,
      `              High: ${e.highTemp.fahrenheit}°F / ${e.highTemp.celsiusConverted}°C  Low: ${e.lowTemp.fahrenheit}°F / ${e.lowTemp.celsiusConverted}°C`,
      '',
    ]),
    '='.repeat(72),
  ];

  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
  logger.info(`[FileReporter] TXT saved: ${filePath}`);
  return filePath;
}

/**
 * Save an HTML summary report.
 * Returns the file path.
 */
export function saveHtml(report: WeatherReport, outputDir: string): string {
  ensureDir(outputDir);
  const filename = `weather_report_${getTimestamp()}.html`;
  const filePath = path.join(outputDir, filename);

  const validationBadge =
    report.validationResults.failed === 0
      ? '<span class="badge pass">ALL PASS</span>'
      : `<span class="badge fail">${report.validationResults.failed} FAIL</span>`;

  const dayRows = report.entries
    .map(
      (e) => `
      <tr>
        <td>${e.dayIndex}</td>
        <td><strong>${e.dateText}</strong></td>
        <td>
          <div class="period day">
            <span class="icon">☀️</span>
            <strong>${e.day.weatherCondition || '—'}</strong><br>
            <span>${Number.isNaN(e.day.temperature.fahrenheit) ? '—' : e.day.temperature.fahrenheit + '°F'}</span>
            <span class="celsius">${Number.isNaN(e.day.temperature.celsiusConverted) ? '' : '(' + e.day.temperature.celsiusConverted + '°C)'}</span>
            ${e.day.temperature.conversionValid ? '<span class="valid">✓</span>' : '<span class="invalid">✗</span>'}
          </div>
        </td>
        <td>${e.day.realFeel || '—'}</td>
        <td>${e.day.humidity || '—'}</td>
        <td>
          <div class="period night">
            <span class="icon">🌙</span>
            <strong>${e.night.weatherCondition || '—'}</strong><br>
            <span>${Number.isNaN(e.night.temperature.fahrenheit) ? '—' : e.night.temperature.fahrenheit + '°F'}</span>
            <span class="celsius">${Number.isNaN(e.night.temperature.celsiusConverted) ? '' : '(' + e.night.temperature.celsiusConverted + '°C)'}</span>
            ${e.night.temperature.conversionValid ? '<span class="valid">✓</span>' : '<span class="invalid">✗</span>'}
          </div>
        </td>
        <td>${e.night.realFeel || '—'}</td>
        <td>${e.night.humidity || '—'}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Weather Report — ${report.city}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f0f4f8; color: #2d3748; }
    header { background: linear-gradient(135deg, #1a56db, #0e9f6e); color: white; padding: 2rem; }
    header h1 { font-size: 1.8rem; margin-bottom: 0.5rem; }
    header p { opacity: 0.9; font-size: 0.95rem; }
    .container { max-width: 1400px; margin: 0 auto; padding: 1.5rem; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin: 1.5rem 0; }
    .card { background: white; border-radius: 8px; padding: 1.2rem; box-shadow: 0 1px 4px rgba(0,0,0,0.1); }
    .card h3 { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; color: #718096; margin-bottom: 0.4rem; }
    .card .value { font-size: 1.5rem; font-weight: 700; color: #2d3748; }
    .card .sub { font-size: 0.85rem; color: #718096; margin-top: 0.2rem; }
    table { width: 100%; border-collapse: collapse; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.1); margin-top: 1.5rem; }
    thead { background: #2d3748; color: white; }
    th { padding: 0.8rem 1rem; text-align: left; font-size: 0.85rem; font-weight: 600; }
    td { padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; font-size: 0.9rem; vertical-align: top; }
    tr:last-child td { border-bottom: none; }
    tr:hover td { background: #f7fafc; }
    tr:nth-child(even) td { background: #fafafa; }
    .period { line-height: 1.6; }
    .period.day { color: #744210; }
    .period.night { color: #2c5282; }
    .celsius { color: #718096; font-size: 0.85rem; }
    .valid { color: #38a169; font-weight: bold; margin-left: 4px; }
    .invalid { color: #e53e3e; font-weight: bold; margin-left: 4px; }
    .badge { display: inline-block; padding: 0.2rem 0.6rem; border-radius: 9999px; font-size: 0.8rem; font-weight: bold; }
    .badge.pass { background: #c6f6d5; color: #276749; }
    .badge.fail { background: #fed7d7; color: #9b2c2c; }
    .section-title { font-size: 1.1rem; font-weight: 700; color: #2d3748; margin: 1.5rem 0 0.75rem; padding-bottom: 0.5rem; border-bottom: 2px solid #e2e8f0; }
    .failures { background: #fff5f5; border: 1px solid #feb2b2; border-radius: 8px; padding: 1rem; margin-top: 1rem; }
    .failures li { margin: 0.3rem 0 0.3rem 1rem; font-size: 0.9rem; color: #742a2a; }
    footer { text-align: center; padding: 2rem; color: #718096; font-size: 0.85rem; }
  </style>
</head>
<body>
  <header>
    <h1>Daily Weather Report — ${report.city}</h1>
    <p>Date Range: ${report.dateRangeText} &nbsp;|&nbsp; ${report.totalDays} days &nbsp;|&nbsp; Generated: ${new Date(report.generatedAt).toLocaleString()}</p>
    <p>Validation: ${validationBadge} (${report.validationResults.passed}/${report.validationResults.totalChecks} temperature conversions passed)</p>
  </header>

  <div class="container">
    <div class="section-title">Summary</div>
    <div class="cards">
      <div class="card">
        <h3>Avg High</h3>
        <div class="value">${report.summary.averageHighF}°F</div>
        <div class="sub">${report.summary.averageHighC}°C</div>
      </div>
      <div class="card">
        <h3>Avg Low</h3>
        <div class="value">${report.summary.averageLowF}°F</div>
        <div class="sub">${report.summary.averageLowC}°C</div>
      </div>
      <div class="card">
        <h3>Max High</h3>
        <div class="value">${report.summary.maxHighF}°F</div>
        <div class="sub">${report.summary.maxHighDay}</div>
      </div>
      <div class="card">
        <h3>Min Low</h3>
        <div class="value">${report.summary.minLowF}°F</div>
        <div class="sub">${report.summary.minLowDay}</div>
      </div>
      <div class="card">
        <h3>Avg Day Humidity</h3>
        <div class="value">${report.summary.averageHumidityDay}%</div>
      </div>
      <div class="card">
        <h3>Avg Night Humidity</h3>
        <div class="value">${report.summary.averageHumidityNight}%</div>
      </div>
      <div class="card">
        <h3>Common Day Condition</h3>
        <div class="value" style="font-size:1rem">${report.summary.mostCommonDayCondition}</div>
      </div>
      <div class="card">
        <h3>Common Night Condition</h3>
        <div class="value" style="font-size:1rem">${report.summary.mostCommonNightCondition}</div>
      </div>
    </div>

    ${
      report.validationResults.failures.length > 0
        ? `<div class="section-title">Validation Failures</div>
           <div class="failures">
             <ul>
               ${report.validationResults.failures
                 .map((f) => `<li>[Day ${f.dayIndex}] ${f.dateText} (${f.period}): ${f.message}</li>`)
                 .join('')}
             </ul>
           </div>`
        : ''
    }

    <div class="section-title">Daily Detail</div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Date</th>
          <th>Day Condition</th>
          <th>Day RealFeel</th>
          <th>Day Humidity</th>
          <th>Night Condition</th>
          <th>Night RealFeel</th>
          <th>Night Humidity</th>
        </tr>
      </thead>
      <tbody>${dayRows}</tbody>
    </table>
  </div>

  <footer>
    Generated by Playwright Weather Scraper &nbsp;|&nbsp; Source: AccuWeather
  </footer>
</body>
</html>`;

  fs.writeFileSync(filePath, html, 'utf-8');
  logger.info(`[FileReporter] HTML saved: ${filePath}`);
  return filePath;
}
