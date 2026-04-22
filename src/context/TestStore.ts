import type { DailyWeatherEntry } from '../types/weather';

export interface TestStore {
  allEntries: DailyWeatherEntry[];
  dateRangeText: string;
  siteUnit: 'F' | 'C';
}

export const createTestStore = (): TestStore => ({
  allEntries: [],
  dateRangeText: '',
  siteUnit: 'C',
});
