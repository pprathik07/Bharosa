/**
 * @name memoryLogger.ts
 * @functionality In-memory log shown in the ?debug=1 panel; gone when the tab closes.
 * @layer adapters
 * @see D9, D19
 */
import type { LogEvent, Logger } from '../ports/logger';

/** In-memory only (D19): shown in the debug panel and gone when the tab closes. */
export class MemoryLogger implements Logger {
  private readonly entries: LogEvent[] = [];

  log(e: LogEvent): void {
    this.entries.push(e);
  }

  events(): readonly LogEvent[] {
    return this.entries;
  }
}
