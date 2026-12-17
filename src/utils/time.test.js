import { formatStart, toLocalInput } from './time';

const now = new Date(2026, 11, 18, 10, 0);

test('formatStart says today and tomorrow, else the date', () => {
    expect(formatStart(new Date(2026, 11, 18, 18, 30).toISOString(), now)).toMatch(/^Today, /);
    expect(formatStart(new Date(2026, 11, 19, 9, 0).toISOString(), now)).toMatch(/^Tomorrow, /);
    expect(formatStart(new Date(2026, 11, 25, 9, 0).toISOString(), now)).not.toMatch(/^(Today|Tomorrow)/);
});

test('toLocalInput formats for datetime-local inputs', () => {
    expect(toLocalInput(new Date(2026, 0, 5, 7, 3))).toBe('2026-01-05T07:03');
});
