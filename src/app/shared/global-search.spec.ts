import { matchAppointments, matchPayments, serverTerm } from './global-search';
import type { Appointment, Payment } from '../core/models';

describe('global search matching', () => {
  const appts = [{ id: 1, customer_id: 9, customer: 'Asha Rao', service: 'Massage', therapist: 'Mina', start_at: '2026-01-02T10:00', status: 'booked' }] as Appointment[];
  const pays = [{ id: 3, invoice_number: 'INV-77', customer: 'Asha Rao', amount: 500, method: 'cash', received_at: '2026-01-02T11:00' }] as Payment[];
  it('matches appointments by every term', () => {
    expect(matchAppointments(appts, 'asha mass')).toHaveLength(1);
    expect(matchAppointments(appts, 'asha zzz')).toHaveLength(0);
    expect(matchAppointments(appts, '')).toHaveLength(0);
  });
  it('matches payments by invoice', () => {
    expect(matchPayments(pays, 'inv-77')[0].url).toBe('/payments');
  });
  it('sends the longest word to the server', () => {
    expect(serverTerm('  asha  massage ')).toBe('massage');
    expect(serverTerm('9845011122')).toBe('9845011122');
  });
});
