import { CalAppt, buildColumns, findConflicts, gridBounds, layoutLanes, minutesFromOffset, minutesOf, snapMinutes, toIso, weekdayOf } from './calendar-grid';
import { WA_PICKER, renderTemplate, waNumber } from './wa';

const appt = (id: number, time: string, dur: number, th = 1, status = 'booked'): CalAppt =>
  ({ id, start_at: `2026-12-09T${time}`, duration_min: dur, therapist_id: th, status, customer: 'C' + id });

describe('calendar-grid logic', () => {
  it('converts times', () => {
    expect(minutesOf('2026-12-09T10:30')).toBe(630);
    expect(toIso('2026-12-09', 570)).toBe('2026-12-09T09:30');
    expect(snapMinutes(607)).toBe(600);
    expect(snapMinutes(608)).toBe(615);
    expect(weekdayOf('2026-12-07')).toBe(0); // Monday
    expect(weekdayOf('2026-12-13')).toBe(6);
  });

  it('puts overlapping bookings in separate lanes and leaves others full width', () => {
    const l = layoutLanes([
      { id: 1, start: 540, end: 600 }, { id: 2, start: 570, end: 630 }, { id: 3, start: 600, end: 660 }, { id: 4, start: 720, end: 780 },
    ]);
    const by = Object.fromEntries(l.map((x) => [x.id, x]));
    expect(by[1].lane).toBe(0); expect(by[2].lane).toBe(1); expect(by[3].lane).toBe(0);
    expect(by[1].lanes).toBe(2); expect(by[3].lanes).toBe(2);
    expect(by[4].lane).toBe(0); expect(by[4].lanes).toBe(1);
  });

  it('detects same-therapist overlaps only, ignoring cancelled and itself', () => {
    const all = [appt(1, '10:00', 60), appt(2, '10:30', 30, 2), appt(3, '10:15', 30, 1, 'cancelled'), appt(4, '11:00', 30)];
    const m = { id: 9, therapist_id: 1, date: '2026-12-09', start: 630, duration: 60 };
    expect(findConflicts(all, m).map((x) => x.id)).toEqual([1, 4]);
    expect(findConflicts(all, { ...m, start: 660, duration: 30 }).map((x) => x.id)).toEqual([4]);
    expect(findConflicts(all, { ...m, id: 1, start: 600, duration: 30 })).toEqual([]);
  });

  it('computes bounds from shifts and widens for appointments', () => {
    const shifts = [{ therapist_id: 1, day_of_week: 2, start_time: '10:00:00', end_time: '18:30:00', shift_is_active: true }];
    expect(gridBounds([], [], ['2026-12-09'])).toEqual({ open: 540, close: 1260 });
    expect(gridBounds([], shifts, ['2026-12-09'])).toEqual({ open: 600, close: 1140 }); // Wednesday
    expect(gridBounds([appt(1, '08:15', 30), appt(2, '19:00', 90)], shifts, ['2026-12-09'])).toEqual({ open: 480, close: 1260 });
  });

  it('maps a drop position to a snapped, in-range start', () => {
    expect(minutesFromOffset(0, 540, 1260, 60)).toBe(540);
    expect(minutesFromOffset(37, 540, 1260, 60)).toBe(570);
    expect(minutesFromOffset(5000, 540, 1260, 60)).toBe(1200); // last start that still fits
    expect(minutesFromOffset(-50, 540, 1260, 60)).toBe(540);
  });

  it('builds a column per therapist (day) or per date (week) with positions', () => {
    const list = [appt(1, '10:00', 60), appt(2, '10:30', 30), appt(3, '09:00', 30, 2)];
    const day = buildColumns(list, ['2026-12-09'], [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], 'day', 540, 1260);
    expect(day.map((c) => c.label)).toEqual(['A', 'B']);
    expect(day[0].items.map((p) => [p.a.id, p.top, p.height, p.lanes, p.conflict])).toEqual([[1, 60, 60, 2, true], [2, 90, 30, 2, true]]);
    const week = buildColumns([...list, { ...appt(5, '12:00', 30), start_at: '2026-12-10T12:00' }], ['2026-12-09', '2026-12-10'], [], 'week', 540, 1260);
    expect(week.map((c) => c.items.length)).toEqual([3, 1]);
  });
});

describe('whatsapp templates', () => {
  it('fills placeholders and blanks unknown ones', () => {
    expect(renderTemplate('Hi {name}, {service} at {time} - {nope}', { name: 'Asha', service: 'Massage', time: '3:00 pm' })).toBe('Hi Asha, Massage at 3:00 pm - ');
    expect(renderTemplate('{business}/{spa}', { spa: 'Zen' })).toBe('Zen/Zen');
  });
  it('offers confirmation, reminder and thank-you with the placeholders', () => {
    expect(WA_PICKER.map((t) => t.id)).toEqual(['confirmation', 'reminder', 'thankyou']);
    const out = renderTemplate(WA_PICKER[0].text, { name: 'A', service: 'S', business: 'B', when: 'W', therapist: 'T' });
    expect(out).toContain('A'); expect(out).toContain('W'); expect(out).not.toContain('{');
  });
  it('normalises phone numbers', () => {
    expect(waNumber('098450 11122')).toBe('919845011122');
    expect(waNumber('+91 98450-11122')).toBe('919845011122');
    expect(waNumber('123')).toBe('');
  });
});
