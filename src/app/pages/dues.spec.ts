import { ageing, csvCell, dueFor, duesCsv, filterDues, inr, DueCustomer } from './dues';

const c = (o: Partial<DueCustomer>): DueCustomer => ({ customer_id: 1, customer: 'A', phone: null, appointment_due: 0, appointment_count: 0, membership_due: 0, membership_count: 0, total_due: 0, oldest: null, days_overdue: 0, items: [], ...o });

describe('dues helpers', () => {
  it('formats rupees', () => expect(inr(123456)).toBe('₹1,23,456'));
  it('filters', () => {
    const rows = [c({ customer_id: 1, appointment_due: 5 }), c({ customer_id: 2, membership_due: 5, days_overdue: 40 })];
    expect(filterDues(rows, 'appointments').map((r) => r.customer_id)).toEqual([1]);
    expect(filterDues(rows, 'memberships').map((r) => r.customer_id)).toEqual([2]);
    expect(filterDues(rows, 'overdue').map((r) => r.customer_id)).toEqual([2]);
    expect(filterDues(rows, 'all').length).toBe(2);
  });
  it('ageing tones', () => {
    expect(ageing(0).tone).toBe('ok'); expect(ageing(10).tone).toBe('gold'); expect(ageing(30).tone).toBe('bad');
  });
  it('dueFor', () => {
    expect(dueFor(c({ appointment_due: 1, membership_due: 1 }))).toBe('appointments and membership');
    expect(dueFor(c({ membership_due: 1 }))).toBe('membership');
  });
  it('csv escapes', () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""'); expect(csvCell('=1+1')).toBe("'=1+1");
    expect(duesCsv([c({ customer: 'X', total_due: 9 })]).split('\r\n')).toHaveLength(2);
  });
});
