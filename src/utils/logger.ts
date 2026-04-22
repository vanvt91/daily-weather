export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  NONE = 4,
}

class Logger {
  private level: LogLevel;
  private testName?: string;

  constructor() {
    const envLevel = process.env.LOG_LEVEL?.toUpperCase();
    this.level =
      envLevel && LogLevel[envLevel as keyof typeof LogLevel] !== undefined
        ? LogLevel[envLevel as keyof typeof LogLevel]
        : LogLevel.INFO;
  }

  setTestName(testName: string): void {
    this.testName = testName;
  }

  clearTestName(): void {
    this.testName = undefined;
  }

  private getTimestamp(): string {
    return new Date().toISOString();
  }

  private formatMessage(level: string, message: string): string {
    const timestamp = this.getTimestamp();
    const testContext = this.testName ? `[${this.testName}]` : '';
    return `[${timestamp}] ${level} ${testContext} ${message}`;
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.DEBUG) {
      console.debug(this.formatMessage('DEBUG', message), ...args);
    }
  }

  info(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.INFO) {
      console.info(this.formatMessage('INFO', message), ...args);
    }
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.WARN) {
      console.warn(this.formatMessage('WARN', message), ...args);
    }
  }

  error(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.ERROR) {
      console.error(this.formatMessage('ERROR', message), ...args);
    }
  }

  step(stepName: string, message?: string): void {
    if (this.level <= LogLevel.INFO) {
      const stepMessage = message
        ? `Step: ${stepName} - ${message}`
        : `Step: ${stepName}`;
      console.info(this.formatMessage('STEP', stepMessage));
    }
  }

  metric(name: string, value: string | number, unit?: string): void {
    if (this.level <= LogLevel.INFO) {
      const metricMessage = unit
        ? `${name}: ${value} ${unit}`
        : `${name}: ${value}`;
      console.info(this.formatMessage('METRIC', metricMessage));
    }
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  getLevel(): LogLevel {
    return this.level;
  }
}

export const logger = new Logger();
