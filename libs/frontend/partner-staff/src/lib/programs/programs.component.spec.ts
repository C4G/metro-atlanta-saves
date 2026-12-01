import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { AuthStore } from '@mas/frontend-shared-auth';
import { ProgramsStore } from '@mas/frontend-shared-data-access';

import ProgramsComponent from './programs.component';

describe('ProgramsComponent', () => {
  const program = (id: string, name: string, isTemplate = false) => ({
    id,
    name,
    description: `<p>${name} description</p>`,
    isTemplate,
    startDate: null,
    endDate: null,
  });
  const card = (
    entry: ReturnType<typeof program>,
    label: string,
    flags: { isInactive?: boolean; isTemplate?: boolean } = {},
  ) => ({
    program: entry,
    label,
    meta: 'Jan 1, 2026 – Jun 1, 2026',
    isInactive: flags.isInactive ?? false,
    isTemplate: flags.isTemplate ?? false,
  });
  const group = (key: string, title: string, cards: ReturnType<typeof card>[], query = '') => ({
    key,
    title,
    emptyText: `No ${title.toLowerCase()}.`,
    query,
    total: cards.length,
    cards,
  });
  const directoryGroups = signal([
    group('active', 'Active programs', [card(program('program-1', 'Financial Foundations'), 'Active')]),
    group('upcoming', 'Upcoming programs', []),
    group('inactive', 'Inactive programs', [
      card(program('program-3', 'Homebuyer Basics'), 'Archived', { isInactive: true }),
    ]),
  ]);
  const getPrograms = jest.fn();
  const setDirectoryQuery = jest.fn();
  const clearDirectoryQueries = jest.fn();
  const open = jest.fn();
  const isAdmin = signal(false);

  beforeEach(() => {
    isAdmin.set(false);
    [getPrograms, setDirectoryQuery, clearDirectoryQueries, open].forEach((fn) => fn.mockClear());

    TestBed.configureTestingModule({
      imports: [ProgramsComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: { user: signal({ partnerId: 'partner-1' }), isStaff: signal(true), isAdmin },
        },
        {
          provide: ProgramsStore,
          useValue: {
            deleteProgram: jest.fn(),
            clearDirectoryQueries,
            directoryGroups,
            getPrograms,
            setDirectoryQuery,
          },
        },
        { provide: MatDialog, useValue: { open } },
      ],
    });
  });

  const panels = (fixture: { nativeElement: HTMLElement }) =>
    Array.from(fixture.nativeElement.querySelectorAll<HTMLElement>('mas-section-panel'));

  it('loads the partner programs into active, upcoming and inactive panels', () => {
    const fixture = TestBed.createComponent(ProgramsComponent);
    fixture.detectChanges();

    expect(clearDirectoryQueries).toHaveBeenCalledTimes(1);
    expect(getPrograms).toHaveBeenCalledWith('partner-1');
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Programs');
    expect(panels(fixture).map((panel) => panel.querySelector('h2')?.textContent?.trim())).toEqual([
      'Active programs',
      'Upcoming programs',
      'Inactive programs',
    ]);
    expect(panels(fixture)[1].textContent).toContain('No upcoming programs.');
  });

  it('shows New program only to admins, in the active panel, with a search in every panel', () => {
    const fixture = TestBed.createComponent(ProgramsComponent);
    fixture.detectChanges();
    expect(panels(fixture).map((panel) => panel.querySelectorAll('input[type="search"]').length)).toEqual([1, 1, 1]);
    expect(fixture.nativeElement.querySelector('button[aria-label="New program"]')).toBeNull();

    isAdmin.set(true);
    fixture.detectChanges();
    expect(panels(fixture).map((panel) => !!panel.querySelector('button[aria-label="New program"]'))).toEqual([
      true,
      false,
      false,
    ]);
    expect(panels(fixture)[2].querySelector('input')?.getAttribute('placeholder')).toBe('Search inactive programs');
  });

  it('searches the panel being typed in', () => {
    const fixture = TestBed.createComponent(ProgramsComponent);
    fixture.detectChanges();
    const input = panels(fixture)[2].querySelector('input') as HTMLInputElement;
    input.value = 'homebuyer';
    input.dispatchEvent(new Event('input'));

    expect(setDirectoryQuery).toHaveBeenCalledWith('inactive', 'homebuyer');
  });

  it('opens programs from their cards', () => {
    const fixture = TestBed.createComponent(ProgramsComponent);
    fixture.detectChanges();
    const [active, , inactive] = panels(fixture);

    expect(active.querySelector('a')?.getAttribute('href')).toBe('/partner-staff/programs/program-1/progress');
    expect(active.textContent).toContain('Active');
    expect(inactive.querySelector('article')?.className).toContain('border-dashed');
    expect(active.querySelector('button[aria-label^="Clone"]')).toBeNull();
    expect(active.querySelector('button[aria-label="More actions for Financial Foundations"]')).not.toBeNull();
  });

  it('opens the create flow with responsive dialog dimensions', () => {
    const fixture = TestBed.createComponent(ProgramsComponent);
    fixture.componentInstance.openCreateDialog();

    expect(open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ width: '60rem', panelClass: 'mas-card-dialog', ariaLabelledBy: 'new-program-heading' }),
    );
  });
});
