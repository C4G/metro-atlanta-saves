import { TestBed } from '@angular/core/testing';
import { ProgramSessionView, zonedTimeToUtc } from '@mas/models';
import { nextSessionWithin } from '@mas/models';
import { daysUntil, NextSessionBannerComponent } from './next-session-banner.component';
import { SessionTicketComponent, sessionTicketView } from './session-ticket.component';

const session = (overrides: Partial<ProgramSessionView> = {}): ProgramSessionView => ({
  id: 'session-1',
  programId: 'program-1',
  month: 4,
  name: 'Month 4 group check-in',
  startsAt: zonedTimeToUtc('2026-11-23', '18:00', 'America/New_York').toISOString(),
  endsAt: zonedTimeToUtc('2026-11-23', '19:30', 'America/New_York').toISOString(),
  timeZone: 'America/New_York',
  place: 'Westside Library, Room B',
  link: 'https://zoom.us/j/84213307715',
  reminderDaysBefore: null,
  ...overrides,
});

describe('sessionTicketView', () => {
  it('describes an upcoming, same-day and finished session', () => {
    expect(sessionTicketView(session(), new Date('2026-11-19T15:00:00Z'))).toEqual(
      expect.objectContaining({
        month: 'Nov',
        day: '23',
        when: 'Mon · 6:00–7:30 PM EST',
        ended: false,
        today: false,
        joinLabel: 'Join online',
      }),
    );
    expect(sessionTicketView(session(), new Date('2026-11-23T20:00:00Z'))).toEqual(
      expect.objectContaining({ today: true, joinLabel: 'Join now' }),
    );
    expect(sessionTicketView(session(), new Date('2026-11-24T02:00:00Z')).ended).toBe(true);
  });
});

describe('next session', () => {
  const now = new Date('2026-11-19T15:00:00Z');
  it('picks the soonest session that hasn’t ended within the next week', () => {
    const later = session({ id: 'later', startsAt: '2026-12-01T23:00:00.000Z', endsAt: '2026-12-02T00:30:00.000Z' });
    const past = session({ id: 'past', startsAt: '2026-11-10T23:00:00.000Z', endsAt: '2026-11-11T00:30:00.000Z' });
    expect(nextSessionWithin([later, past, session()], now)?.id).toBe('session-1');
    expect(nextSessionWithin([later, past], now)).toBeNull();
    expect(daysUntil(session().startsAt, now)).toBe(4);
  });
});

describe('SessionTicketComponent', () => {
  const render = (value: ProgramSessionView, layout: 'inline' | 'stack' = 'inline') => {
    const fixture = TestBed.createComponent(SessionTicketComponent);
    fixture.componentRef.setInput('session', value);
    fixture.componentRef.setInput('layout', layout);
    fixture.componentRef.setInput('now', new Date('2026-11-19T15:00:00Z'));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('links to the online session in a new tab', () => {
    const element = render(session());
    const link = element.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://zoom.us/j/84213307715');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(element.textContent).toContain('Westside Library, Room B');
  });

  it('says in-person only, without a button, when there is no link', () => {
    const element = render(session({ link: null }), 'stack');
    expect(element.querySelector('a, button')).toBeNull();
    expect(element.textContent).toContain('In-person only');
  });

  it('marks a finished session as ended', () => {
    const element = render(session({ startsAt: '2026-11-10T23:00:00.000Z', endsAt: '2026-11-11T00:30:00.000Z' }));
    expect(element.textContent).toContain('Ended');
    expect(element.querySelector('a')).toBeNull();
  });

  it('counts down to the next session in the banner', () => {
    const fixture = TestBed.createComponent(NextSessionBannerComponent);
    fixture.componentRef.setInput('session', session());
    fixture.componentRef.setInput('programName', 'Pilot');
    fixture.componentRef.setInput('now', new Date('2026-11-19T15:00:00Z'));
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('Next session · Pilot , in 4 days');
    expect(text).toContain('Nov 23 · Mon · 6:00–7:30 PM EST');
  });
});
