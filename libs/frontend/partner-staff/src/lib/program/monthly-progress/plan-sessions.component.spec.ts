import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ProgramSessionsStore } from '@mas/frontend-shared-data-access';
import { ProgramSessionView, zonedTimeToUtc } from '@mas/models';
import {
  draftFromSession,
  emptySessionDraft,
  PlanSessionsComponent,
  sessionDraftProblem,
  sessionRowMeta,
} from './plan-sessions.component';

const saved: ProgramSessionView = {
  id: 'session-1',
  programId: 'program-1',
  month: 4,
  name: 'Month 4 group check-in',
  startsAt: zonedTimeToUtc('2026-11-23', '18:00', 'America/Chicago').toISOString(),
  endsAt: zonedTimeToUtc('2026-11-23', '19:30', 'America/Chicago').toISOString(),
  timeZone: 'America/Chicago',
  place: 'Westside Library',
  link: null,
  reminderDaysBefore: 7,
};

describe('session drafts', () => {
  it('explains what is missing before a session can be saved', () => {
    const draft = { ...emptySessionDraft('2026-11-01'), name: 'Check-in' };
    expect(sessionDraftProblem({ ...draft, name: ' ' })).toBe('Give the session a name.');
    expect(sessionDraftProblem({ ...draft, date: '' })).toBe('Choose the date.');
    expect(sessionDraftProblem({ ...draft, endTime: '17:00' })).toBe('The session has to end after it starts.');
    expect(sessionDraftProblem({ ...draft, link: 'zoom.us/j/1' })).toBe('Online links start with https://');
    expect(sessionDraftProblem(draft)).toBe('');
  });

  it('edits a saved session in its own time zone and describes it in the list', () => {
    expect(draftFromSession(saved)).toEqual({
      name: 'Month 4 group check-in',
      date: '2026-11-23',
      startTime: '18:00',
      endTime: '19:30',
      timeZone: 'America/Chicago',
      place: 'Westside Library',
      link: '',
      reminderDaysBefore: 7,
    });
    expect(sessionRowMeta(saved)).toBe('Mon, Nov 23 · 6:00–7:30 PM CST · Westside Library');
  });
});

describe('PlanSessionsComponent', () => {
  it('adds a session to the month and lists it', () => {
    TestBed.configureTestingModule({
      providers: [
        ProgramSessionsStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNativeDateAdapter(),
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
      ],
    });
    const store = TestBed.inject(ProgramSessionsStore);
    const http = TestBed.inject(HttpTestingController);
    store.load('program-1');
    http.expectOne('/api/programs/program-1/sessions').flush([]);
    const fixture = TestBed.createComponent(PlanSessionsComponent);
    fixture.componentRef.setInput('month', { n: 4, label: 'Month 4', minDue: '2026-11-01', maxDue: '2026-11-30' });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;

    (
      Array.from(element.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Add a session'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    fixture.componentInstance.patch({ name: 'Month 4 group check-in', date: '2026-11-23', place: 'Library' });
    fixture.componentInstance.submit();

    const request = http.expectOne('/api/programs/program-1/sessions');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Month 4 group check-in',
      date: '2026-11-23',
      startTime: '18:00',
      endTime: '19:30',
      timeZone: 'America/New_York',
      place: 'Library',
      link: null,
      reminderDaysBefore: null,
      month: 4,
    });
    request.flush({
      ...saved,
      timeZone: 'America/New_York',
      startsAt: '2026-11-23T23:00:00.000Z',
      endsAt: '2026-11-24T00:30:00.000Z',
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('1 session');
    expect(element.textContent).toContain('Mon, Nov 23 · 6:00–7:30 PM EST · Westside Library');
    http.verify();
  });
});
