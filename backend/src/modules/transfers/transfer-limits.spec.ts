import { exceedsDailyLimit, TRANSFER_MAX_PER_DAY } from './transfer-limits.js';

describe('daily limit', () => {
  it('सीमा तक ठीक, एक paisa ऊपर नहीं', () => {
    expect(exceedsDailyLimit(0n, TRANSFER_MAX_PER_DAY, TRANSFER_MAX_PER_DAY)).toBe(false);
    expect(exceedsDailyLimit(1n, TRANSFER_MAX_PER_DAY, TRANSFER_MAX_PER_DAY)).toBe(true);
    expect(exceedsDailyLimit(19_999_900n, 100n, TRANSFER_MAX_PER_DAY)).toBe(false);
    expect(exceedsDailyLimit(19_999_901n, 100n, TRANSFER_MAX_PER_DAY)).toBe(true);
  });
});
