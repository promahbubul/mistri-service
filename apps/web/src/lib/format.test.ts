import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatDate,
  formatDateTime,
  formatMonth,
  formatTaka,
  formatTime,
  todayInDhaka,
} from './format';

describe('formatDate', () => {
  it('shows the Dhaka date in Bangla', () => {
    expect(formatDate('2026-12-12T09:30:00Z')).toBe('১২ ডিসেম্বর ২০২৬');
  });

  it('moves to the next day after 18:00 UTC (midnight in Dhaka)', () => {
    expect(formatDate('2026-12-31T17:59:00Z')).toBe('৩১ ডিসেম্বর ২০২৬');
    expect(formatDate('2026-12-31T18:00:00Z')).toBe('১ জানুয়ারি ২০২৭');
  });

  it('accepts a Date', () => {
    expect(formatDate(new Date(Date.UTC(2026, 1, 3, 0, 0)))).toBe('৩ ফেব্রুয়ারি ২০২৬');
  });

  it('throws on an invalid date instead of printing "NaN"', () => {
    expect(() => formatDate('not a date')).toThrow(TypeError);
  });
});

describe('formatTime', () => {
  it.each([
    ['2026-12-12T22:30:00Z', 'ভোর ৪:৩০'], // 04:30 Dhaka
    ['2026-12-12T03:05:00Z', 'সকাল ৯:০৫'], // 09:05
    ['2026-12-12T06:00:00Z', 'দুপুর ১২:০০'], // 12:00
    ['2026-12-12T09:30:00Z', 'বিকাল ৩:৩০'], // 15:30
    ['2026-12-12T12:45:00Z', 'সন্ধ্যা ৬:৪৫'], // 18:45
    ['2026-12-12T15:00:00Z', 'রাত ৯:০০'], // 21:00
    ['2026-12-12T18:00:00Z', 'রাত ১২:০০'], // 00:00
  ])('%s → %s', (iso, expected) => {
    expect(formatTime(iso)).toBe(expected);
  });
});

describe('formatMonth', () => {
  it('names the month in Bangla', () => {
    expect(formatMonth('2026-01')).toBe('জানুয়ারি ২০২৬');
    expect(formatMonth('2026-12')).toBe('ডিসেম্বর ২০২৬');
  });

  it('refuses anything else', () => {
    expect(() => formatMonth('2026-13')).toThrow(TypeError);
  });
});

describe('formatDateTime', () => {
  it('joins date and time', () => {
    expect(formatDateTime('2026-12-12T09:30:00Z')).toBe('১২ ডিসেম্বর ২০২৬, বিকাল ৩:৩০');
  });
});

describe('re-exports from src/contracts', () => {
  it('formats poisha as taka', () => {
    expect(formatTaka(240000)).toBe('৳২,৪০০');
  });
});

describe('todayInDhaka', () => {
  afterEach(() => vi.useRealTimers());

  it('gives the date field value for today in Dhaka', () => {
    vi.useFakeTimers({ now: new Date('2026-03-05T10:00:00Z') });
    expect(todayInDhaka()).toBe('2026-03-05');
  });

  it('is already tomorrow after 18:00 UTC', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T18:30:00Z') });
    expect(todayInDhaka()).toBe('2027-01-01');
  });
});
