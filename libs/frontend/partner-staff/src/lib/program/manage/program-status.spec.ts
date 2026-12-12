import { TestBed } from '@angular/core/testing';
import { ProgramStatusComponent } from './program-status.component';

describe('ProgramStatusComponent', () => {
  const render = (inactiveAt: string | null) => {
    const fixture = TestBed.createComponent(ProgramStatusComponent);
    const changes: boolean[] = [];
    fixture.componentRef.setInput('programName', 'Pilot');
    fixture.componentRef.setInput('inactiveAt', inactiveAt);
    fixture.componentInstance.changed.subscribe((active) => changes.push(active));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      Array.from(element.querySelectorAll('button')).find((item) => item.textContent?.trim().endsWith(name)) as
        | HTMLButtonElement
        | undefined;
    return { fixture, element, changes, button };
  };

  it('asks before making a program inactive', () => {
    const { fixture, element, changes, button } = render(null);
    expect(element.textContent).toContain('Active.');

    button('Make inactive')?.click();
    fixture.detectChanges();
    expect(changes).toEqual([]);
    expect(element.textContent).toContain('Make Pilot inactive?');

    button('Keep active')?.click();
    fixture.detectChanges();
    expect(element.textContent).not.toContain('Make Pilot inactive?');

    button('Make inactive')?.click();
    fixture.detectChanges();
    const confirm = element.querySelector('#program-status-confirm button:last-child') as HTMLButtonElement;
    confirm.click();
    expect(changes).toEqual([false]);
  });

  it('shows when a program became inactive and makes it active again in one step', () => {
    const { element, changes, button } = render('2026-12-03T15:00:00.000Z');
    expect(element.textContent).toContain('Inactive programs since Dec 3, 2026');

    button('Make active again')?.click();
    expect(changes).toEqual([true]);
  });
});
