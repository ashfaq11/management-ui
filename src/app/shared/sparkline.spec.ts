import { TestBed } from '@angular/core/testing';
import { Sparkline } from './sparkline';

function render(values: number[] | null, label = 'Appointments') {
  const f = TestBed.createComponent(Sparkline);
  f.componentRef.setInput('values', values);
  f.componentRef.setInput('label', label);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('Sparkline', () => {
  it('draws a polyline and area with role=img label', () => {
    const el = render([1, 3, 2, 5]);
    const svg = el.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toContain('rising');
    expect(svg.getAttribute('aria-label')).toContain('from 1 to 5');
    expect(el.querySelector('polyline')!.getAttribute('points')!.split(' ')).toHaveLength(4);
    expect(el.querySelector('polygon')).toBeTruthy();
  });
  it('handles empty series', () => {
    const el = render([]);
    expect(el.querySelector('polyline')).toBeNull();
    expect(el.querySelector('svg')!.getAttribute('aria-label')).toBe('Appointments: no data');
    expect(render(null).querySelector('line')).toBeTruthy();
  });
  it('handles flat and single-point series without NaN', () => {
    const flat = render([4, 4, 4]);
    expect(flat.querySelector('polyline')!.getAttribute('points')).not.toContain('NaN');
    expect(flat.querySelector('svg')!.getAttribute('aria-label')).toContain('steady at 4');
    expect(render([7]).querySelector('polyline')!.getAttribute('points')).not.toContain('NaN');
  });
});
