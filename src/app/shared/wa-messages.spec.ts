import { describe, expect, it } from 'vitest';
import { WA_DEFAULTS, durationWords, membershipBlock, renderTemplate } from './wa';

describe('confirmation and thank-you messages', () => {
  it('words the session length', () => {
    expect(durationWords(60)).toBe('60 Minutes');
    expect(durationWords(60, true)).toBe('1 Hour');
    expect(durationWords(90)).toBe('90 Minutes');
    expect(durationWords(90, true)).toBe('1.5 Hours');
    expect(durationWords(120, true)).toBe('2 Hours');
  });
  it('shows membership id and what is left, or nothing', () => {
    expect(membershipBlock(10, 'hours', 1.5)).toContain('*Membership ID:* MH-10');
    expect(membershipBlock(10, 'hours', 1.5)).toContain('*Remaining Balance:* 1.5 Hours');
    expect(membershipBlock(null, null, null)).toBe('');
  });
  it('fills the confirmation like the sample', () => {
    const t = renderTemplate(WA_DEFAULTS.confirmation, { name: 'Venu Gopal Sir', business: 'Zenora Spa', service: 'Aromatherapy',
      duration: '60 Minutes', time_range: '5:00 PM – 6:00 PM', date: '19 Dec 2026', therapist: 'Anju', membership: membershipBlock(10, 'hours', 1.5), signoff: '\n📞 9381786397' });
    expect(t).toContain('*Therapy:* Aromatherapy');
    expect(t).toContain('*Time:* 5:00 PM – 6:00 PM, 19 Dec 2026');
    expect(t).toContain('MH-10');
    expect(t.endsWith('📞 9381786397')).toBe(true);
  });
  it('leaves no stray placeholders when there is no membership', () => {
    const t = renderTemplate(WA_DEFAULTS.thankyou, { name: 'A', business: 'B', service: 'S', therapist: 'T', time_range: '1:35 PM – 2:35 PM', duration_hours: '1 Hour', membership: '' });
    expect(t).not.toMatch(/[{}]/);
    expect(t).toContain('Time: 1:35 PM – 2:35 PM (1 Hour)');
  });
});
