import { busy } from './auto-refresh';

describe('auto refresh', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('is idle on a plain page', () => {
    document.body.innerHTML = '<button>Go</button>';
    expect(busy()).toBe(false);
  });
  it('waits while a dialog is open', () => {
    document.body.innerHTML = '<div role="dialog">Complete</div>';
    expect(busy()).toBe(true);
  });
  it('waits while someone types', () => {
    document.body.innerHTML = '<input id="x">';
    (document.getElementById('x') as HTMLInputElement).focus();
    expect(busy()).toBe(true);
  });
});
