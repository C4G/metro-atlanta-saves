import { DEFAULT_PROGRAM_SETUP, ProgramTemplateView } from '@mas/models';
import { emptyTemplateDraft, fitToMonths } from './template-editor-dialog.component';
import { blankSession, dueDayLabel, sessionProblem, templateSessionMeta } from './template-plan.component';
import { templateChips, templateCounts } from './program-templates.component';

const template: ProgramTemplateView = {
  id: 'template-1',
  name: 'BRE $1,500',
  description: null,
  months: 6,
  startDate: null,
  monthDates: null,
  setup: { ...DEFAULT_PROGRAM_SETUP, savingsRule: 'total', savingsAmount: 1500, creditScore: false, creditBonus: null },
  workshops: [],
  tasks: [
    {
      month: 1,
      name: 'Open an account',
      dueDay: 10,
      reminderDaysBefore: null,
      requiresReview: true,
      educationalContentId: null,
    },
  ],
  sessions: [],
  usedBy: 0,
  updatedAt: '2026-11-03T12:00:00.000Z',
  updatedBy: null,
};

describe('program templates', () => {
  it('lists what each template tracks, crossing out what is off', () => {
    expect(templateChips(template)).toEqual([
      { label: '$1500 by the end', on: true },
      { label: 'Credit score', on: false },
      { label: '1 payout', on: true },
    ]);
    expect(templateCounts(template)).toBe('6 months · 1 task · 0 sessions');
  });

  it('drops tasks, sessions and payouts past the new length', () => {
    const draft = {
      ...emptyTemplateDraft(),
      setup: { ...DEFAULT_PROGRAM_SETUP, midPayouts: [{ month: 4, amount: 200, proof: true }] },
      tasks: [{ ...template.tasks[0], month: 5 }],
      sessions: [{ ...blankSession(2), name: 'Check-in' }],
      monthDates: Array.from({ length: 6 }, (_, index) => ({
        start: `2027-0${index + 1}-01`,
        end: `2027-0${index + 1}-20`,
      })),
    };
    const fitted = fitToMonths(draft, 4);
    expect(fitted.months).toBe(4);
    expect(fitted.monthDates).toHaveLength(4);
    expect(fitted.setup.midPayouts).toEqual([]);
    expect(fitted.tasks).toEqual([]);
    expect(fitted.sessions).toHaveLength(1);
  });

  it('describes and checks plan sessions', () => {
    const session = { ...blankSession(1), name: 'Orientation', day: 3, place: 'Library', link: 'https://zoom.us/j/1' };
    expect(templateSessionMeta(session)).toBe('Day 3 · 6:00 PM–7:30 PM Eastern · Library · Online link');
    expect(sessionProblem({ ...session, link: 'zoom.us' })).toBe('Online links start with https://');
    expect(sessionProblem({ ...session, endTime: '17:00' })).toBe('The session has to end after it starts.');
    expect(dueDayLabel(null)).toBe('No due date');
  });
});
