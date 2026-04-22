import type { Page } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { DailyForecastPage } from '../pages/DailyForecastPage';
import { DayDetailPage } from '../pages/DayDetailPage';
import { HourlyForecastPage } from '../pages/HourlyForecastPage';
import type { TestStore } from './TestStore';

/**
 * Test-scoped container that lazy-loads page objects on first access
 * and exposes the worker-scoped shared state store.
 */
export class AppContext {
  private _homePage?: HomePage;
  private _dailyForecastPage?: DailyForecastPage;
  private _dayDetailPage?: DayDetailPage;
  private _hourlyForecastPage?: HourlyForecastPage;

  constructor(
    public readonly page: Page,
    public readonly store: TestStore,
  ) {}

  get homePage(): HomePage {
    return (this._homePage ??= new HomePage(this.page));
  }

  get dailyForecastPage(): DailyForecastPage {
    return (this._dailyForecastPage ??= new DailyForecastPage(this.page));
  }

  get dayDetailPage(): DayDetailPage {
    return (this._dayDetailPage ??= new DayDetailPage(this.page));
  }

  get hourlyForecastPage(): HourlyForecastPage {
    return (this._hourlyForecastPage ??= new HourlyForecastPage(this.page));
  }
}
