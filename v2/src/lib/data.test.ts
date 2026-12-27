import { describe, expect, it } from 'vitest';
import { fmtAcres, rulesOutdated } from './data';

describe('rulesOutdated', () => {
  it('turns at midnight on New Year in Maine, not in UTC', () => {
    expect(rulesOutdated(new Date('2027-01-01T00:00:00Z'))).toBe(false);
    expect(rulesOutdated(new Date('2027-01-01T04:59:59Z'))).toBe(false);
    expect(rulesOutdated(new Date('2027-01-01T05:00:00Z'))).toBe(true);
  });
});
describe('fmtAcres', () => {
  it('never shows a small water as 0.0', () => {
    expect([0.001, 0.049, 0.05, 0].map(fmtAcres)).toEqual(['<0.1', '<0.1', '0.1', '0.0']);
  });
  it('drops the decimal once the number would read as 10', () => {
    expect([9.94, 9.95, 75471.6].map(fmtAcres)).toEqual(['9.9', '10', '75,472']);
  });
});
