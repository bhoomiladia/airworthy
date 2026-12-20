// Required test 1: serial range bounds, prefix mismatch, unparseable → unknown.
import { describe, expect, it } from 'vitest';
import { normalizeSerial, parseSerial, serialExcluded, serialInRange, serialMatches } from '../src/serial';

describe('serial numbers', () => {
  it('normalizes and parses', () => {
    expect(normalizeSerial(' l-48213 51a ')).toBe('L4821351A');
    expect(parseSerial('AU-1234B')).toEqual({ prefix: 'AU', number: 1234, suffix: 'B' });
    expect(parseSerial('12-34X-5')).toBeNull();
  });

  it('includes both range bounds', () => {
    const r = { from: '170061', to: '180501' };
    expect(serialInRange('170061', r)).toBe('yes');
    expect(serialInRange('180501', r)).toBe('yes');
    expect(serialInRange('170060', r)).toBe('no');
    expect(serialInRange('180502', r)).toBe('no');
  });

  it('does not match across a prefix or suffix mismatch', () => {
    const r = { from: 'AU100', to: 'AU200' };
    expect(serialInRange('AU150', r)).toBe('yes');
    expect(serialInRange('CH150', r)).toBe('no');
    expect(serialInRange('AU150A', r)).toBe('no');
  });

  it('returns unknown (never false) when a side will not parse', () => {
    expect(serialInRange('12-AB-34', { from: '1', to: '99' })).toBe('unknown');
    expect(serialInRange('50', { from: 'A1-B', to: '99' })).toBe('unknown');
    expect(serialInRange('50', { from: 'A1', to: 'B99' })).toBe('unknown');
  });

  it('applies list, ranges, allSerials and suffixIn filters', () => {
    expect(serialMatches('X-9', { ranges: [], list: ['x9'], allSerials: false })).toBe('yes');
    expect(serialMatches('500', { ranges: [{ from: '1', to: '99' }], list: [], allSerials: false })).toBe('no');
    expect(serialMatches('5?5', { ranges: [{ from: '1', to: '99' }], list: [], allSerials: false })).toBe('unknown');
    const nonSuffixOrE = { ranges: [], list: [], allSerials: true, suffixIn: ['', 'E'] };
    expect(serialMatches('CH12345', nonSuffixOrE)).toBe('yes');
    expect(serialMatches('CH12345E', nonSuffixOrE)).toBe('yes');
    expect(serialMatches('CH12345A', nonSuffixOrE)).toBe('no');
    expect(serialMatches('??', nonSuffixOrE)).toBe('unknown');
  });

  it('applies exclusions', () => {
    expect(serialExcluded('175000', { ranges: [], list: ['175000'] })).toBe('yes');
    expect(serialExcluded('175000', { ranges: [{ from: '176000', to: '177000' }], list: [] })).toBe('no');
  });
});
