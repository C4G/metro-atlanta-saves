import { DEFAULT_PROGRAM_SETUP } from '@mas/models';
import {
  DirectoryProgram,
  EMPTY_PROGRAM_FILTERS,
  matchesProgramFilters,
  NO_TEMPLATE,
  programFilterChips,
  programFilterCount,
  programFilterOptions,
  withProgramFilter,
} from './program-filters';

const program = (overrides: Partial<DirectoryProgram>) =>
  ({
    id: 'program',
    name: 'Program',
    partnerId: 'partner-1',
    partner: { name: 'Frontline Housing' },
    templateId: null,
    template: null,
    startDate: new Date(2027, 2, 1),
    setup: DEFAULT_PROGRAM_SETUP,
    ...overrides,
  }) as DirectoryProgram;

const spring = program({ id: 'spring', templateId: 'template-1', template: { name: 'Spring savers' } });
const westside = program({
  id: 'westside',
  partnerId: 'partner-2',
  partner: { name: 'Westside Credit Union' },
  startDate: new Date(2026, 8, 1),
  setup: { ...DEFAULT_PROGRAM_SETUP, savingsDestination: 'brokerage', creditScore: false, creditBonus: null },
});
const undated = program({ id: 'undated', startDate: null });

describe('program filters', () => {
  it('builds choices from the programs in a section', () => {
    expect(programFilterOptions([spring, westside, undated])).toEqual({
      partners: [
        { value: 'partner-1', label: 'Frontline Housing' },
        { value: 'partner-2', label: 'Westside Credit Union' },
      ],
      years: [
        { value: '2027', label: '2027' },
        { value: '2026', label: '2026' },
      ],
      templates: [
        { value: 'template-1', label: 'Spring savers' },
        { value: NO_TEMPLATE, label: 'No template' },
      ],
    });
  });

  it('matches programs on every filter at once', () => {
    const pick = (filters: typeof EMPTY_PROGRAM_FILTERS) =>
      [spring, westside, undated].filter((entry) => matchesProgramFilters(entry, filters)).map(({ id }) => id);
    expect(pick(EMPTY_PROGRAM_FILTERS)).toEqual(['spring', 'westside', 'undated']);
    expect(pick(withProgramFilter(EMPTY_PROGRAM_FILTERS, 'year', '2027'))).toEqual(['spring']);
    expect(pick(withProgramFilter(EMPTY_PROGRAM_FILTERS, 'templateId', NO_TEMPLATE))).toEqual(['westside', 'undated']);
    expect(pick({ ...EMPTY_PROGRAM_FILTERS, partnerId: 'partner-2', savings: 'brokerage', credit: 'off' })).toEqual([
      'westside',
    ]);
    expect(pick({ ...EMPTY_PROGRAM_FILTERS, credit: 'off', partnerId: 'partner-1' })).toEqual([]);
  });

  it('names the filters in use and clears one with an empty value', () => {
    const filters = { ...EMPTY_PROGRAM_FILTERS, partnerId: 'partner-2', year: 2026, savings: 'brokerage' as const };
    const options = programFilterOptions([spring, westside]);
    expect(programFilterCount(filters)).toBe(3);
    expect(programFilterChips(filters, options).map(({ label }) => label)).toEqual([
      'Westside Credit Union',
      '2026',
      'Brokerage account',
    ]);
    expect(withProgramFilter(filters, 'year', '').year).toBeNull();
  });
});
