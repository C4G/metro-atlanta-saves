import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { AuthStore } from '@mas/frontend-shared-auth';
import { PartnersStore, ProgramsStore, ProgramTemplatesStore } from '@mas/frontend-shared-data-access';
import { DEFAULT_PROGRAM_SETUP, ProgramTemplateView } from '@mas/models';
import { NewProgramDialogComponent, programEndLabel, templateMeta, usageLabel } from './new-program-dialog.component';

const template: ProgramTemplateView = {
  id: 'template-1',
  name: 'Wealth Builders United',
  description: 'Investing cohort',
  months: 5,
  startDate: '2027-03-01',
  monthDates: [{ start: '2027-03-01', end: '2027-04-15' }],
  setup: {
    ...DEFAULT_PROGRAM_SETUP,
    creditScore: false,
    creditBonus: null,
    midPayouts: [{ month: 2, amount: 200, proof: true }],
  },
  workshops: ['Orientation', 'Investing 101'],
  tasks: [],
  sessions: [],
  usedBy: 2,
  updatedAt: '2026-11-12T12:00:00.000Z',
  updatedBy: 'Dana Brooks',
};

describe('new program helpers', () => {
  it('describes templates and when a program ends', () => {
    expect(templateMeta(template)).toBe('$100 a month · no credit score · 2 payouts · 5 months');
    expect(usageLabel(0)).toBe('Not used yet');
    expect(usageLabel(1)).toBe('Used by 1 program');
    expect(programEndLabel('2027-03-01', 6, 'en-US')).toBe('Ends Aug 31, 2027');
    expect(programEndLabel('', 6, 'en-US')).toBe('');
  });
});

describe('NewProgramDialogComponent', () => {
  const addProgram = jest.fn();
  const navigate = jest.fn();
  const close = jest.fn();
  const templates = signal<ProgramTemplateView[]>([]);
  const isAdmin = signal(true);
  const getPartners = jest.fn();

  const setup = () => {
    TestBed.configureTestingModule({
      imports: [NewProgramDialogComponent],
      providers: [
        provideNativeDateAdapter(),
        { provide: MatDialogRef, useValue: { close } },
        { provide: AuthStore, useValue: { isAdmin, user: signal({ partnerId: 'partner-7' }) } },
        { provide: Router, useValue: { navigate } },
        { provide: ProgramsStore, useValue: { programSaving: signal(false), addProgram } },
        {
          provide: PartnersStore,
          useValue: { partners: signal([]), getPartners },
        },
      ],
    });
    TestBed.overrideProvider(ProgramTemplatesStore, {
      useValue: { load: jest.fn(), loading: signal(false), loaded: signal(true), templates },
    });
    const fixture = TestBed.createComponent(NewProgramDialogComponent);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  };
  const click = (element: HTMLElement, text: string) =>
    (
      Array.from(element.querySelectorAll('button')).find((button) =>
        button.textContent?.includes(text),
      ) as HTMLButtonElement
    ).click();

  beforeEach(() => {
    jest.clearAllMocks();
    isAdmin.set(true);
  });
  afterEach(() => TestBed.resetTestingModule());

  it('explains when there are no templates and offers to start blank', () => {
    templates.set([]);
    const { fixture, element } = setup();
    click(element, 'Start from a template');
    fixture.detectChanges();
    expect(element.textContent).toContain('No templates yet');
    expect(fixture.componentInstance.canContinue()).toBe(false);
    click(element, 'Start blank instead');
    fixture.detectChanges();
    expect(fixture.componentInstance.mode()).toBe('blank');
    expect(fixture.componentInstance.canContinue()).toBe(true);
  });

  it('fills the setup and details from a template and creates the program', () => {
    templates.set([template]);
    const { fixture, element } = setup();
    const dialog = fixture.componentInstance;
    click(element, 'Start from a template');
    fixture.detectChanges();
    click(element, 'Wealth Builders United');
    fixture.detectChanges();
    click(element, 'Continue');
    fixture.detectChanges();
    expect(element.textContent).toContain('Filled in from Wealth Builders United');
    expect(dialog.setup().creditScore).toBe(false);
    expect(dialog.dates()).toEqual({
      startDate: '2027-03-01',
      months: 5,
      customDates: [{ start: '2027-03-01', end: '2027-04-15' }],
    });
    expect(element.querySelector('mas-program-dates-editor')).not.toBeNull();

    click(element, 'Continue');
    fixture.detectChanges();
    click(element, 'Create program');
    fixture.detectChanges();
    expect(element.textContent).toContain('Give the program a name.');
    expect(addProgram).not.toHaveBeenCalled();

    dialog.programName.set(' WBU Cohort 4 ');
    dialog.partnerId.set('partner-1');
    dialog.create();
    const sent = addProgram.mock.calls[0][0];
    expect(sent).toEqual(
      expect.objectContaining({
        name: 'WBU Cohort 4',
        partnerId: 'partner-1',
        months: 5,
        workshops: ['Orientation', 'Investing 101'],
        templateId: 'template-1',
        description: 'Investing cohort',
        startDate: new Date('2027-03-01T00:00'),
      }),
    );
    expect(sent.monthDates).toHaveLength(5);
    expect(sent.monthDates[0]).toEqual({ start: '2027-03-01', end: '2027-04-15' });
    expect(sent.monthDates[1]).toEqual({ start: '2027-04-16', end: '2027-05-15' });
    sent.onCreated({ id: 'program-9' });
    expect(close).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/partner-staff/programs', 'program-9', 'manage']);
  });

  it('lets partner staff start only from a template, for their own partner', () => {
    isAdmin.set(false);
    templates.set([template]);
    const { fixture, element } = setup();
    const dialog = fixture.componentInstance;
    expect(element.textContent).not.toContain('Start blank');
    expect(dialog.mode()).toBe('template');
    expect(getPartners).not.toHaveBeenCalled();
    expect(dialog.canContinue()).toBe(false);

    click(element, 'Wealth Builders United');
    fixture.detectChanges();
    click(element, 'Continue');
    fixture.detectChanges();
    expect(element.querySelector('mas-setup-editor')).toBeNull();
    expect(element.querySelector('mas-setup-summary')).not.toBeNull();
    expect(element.textContent).toContain('Only admins can change the setup.');

    click(element, 'Continue');
    fixture.detectChanges();
    expect(element.querySelector('#new-program-partner')).toBeNull();
    dialog.programName.set('WBU Cohort 5');
    dialog.create();
    expect(addProgram.mock.calls[0][0]).toEqual(
      expect.objectContaining({ partnerId: 'partner-7', templateId: 'template-1' }),
    );
  });

  it('tells partner staff to ask an admin when there are no templates', () => {
    isAdmin.set(false);
    templates.set([]);
    const { element } = setup();
    expect(element.textContent).toContain('only admins can create templates');
    expect(element.textContent).not.toContain('Start blank instead');
  });
});
