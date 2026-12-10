import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EmptyState } from './empty-state';
import { Skeleton } from './skeleton';

describe('EmptyState / Skeleton', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renders title, hint and link action', () => {
    const f = TestBed.createComponent(EmptyState);
    f.componentRef.setInput('title', 'Nothing yet');
    f.componentRef.setInput('hint', 'Add one');
    f.componentRef.setInput('actionLabel', 'Add');
    f.componentRef.setInput('actionLink', '/x');
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('Nothing yet');
    expect(el.textContent).toContain('Add one');
    expect(el.querySelector('a.es-action')).toBeTruthy();
  });

  it('renders a button action when no link', () => {
    const f = TestBed.createComponent(EmptyState);
    let hit = false;
    f.componentRef.setInput('title', 't');
    f.componentRef.setInput('actionLabel', 'Go');
    f.componentRef.setInput('action', () => { hit = true; });
    f.detectChanges();
    (f.nativeElement.querySelector('button.es-action') as HTMLButtonElement).click();
    expect(hit).toBe(true);
  });

  it('renders the requested number of skeleton rows', () => {
    const f = TestBed.createComponent(Skeleton);
    f.componentRef.setInput('rows', 4);
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.skeleton').length).toBe(4);
  });
});
