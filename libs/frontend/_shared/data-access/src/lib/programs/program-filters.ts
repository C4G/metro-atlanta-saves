import { resolveSetup, SavingsDestination } from '@mas/models';
import type { Program } from '@mas/prisma-client/browser';

export type DirectoryProgram = Program & {
  partner?: { name: string } | null;
  template?: { name: string } | null;
};

export type CreditFilter = 'on' | 'off';

export type ProgramFilters = {
  partnerId: string | null;
  year: number | null;
  templateId: string | null;
  savings: SavingsDestination | null;
  credit: CreditFilter | null;
};

export type ProgramFilterKey = keyof ProgramFilters;

export const NO_TEMPLATE = 'none';

export const EMPTY_PROGRAM_FILTERS: ProgramFilters = {
  partnerId: null,
  year: null,
  templateId: null,
  savings: null,
  credit: null,
};

export type FilterOption = { value: string; label: string };

export type ProgramFilterOptions = {
  partners: FilterOption[];
  years: FilterOption[];
  templates: FilterOption[];
};

export const SAVINGS_FILTER_OPTIONS: FilterOption[] = [
  { value: 'savings', label: 'Savings account' },
  { value: 'brokerage', label: 'Brokerage account' },
];

export const CREDIT_FILTER_OPTIONS: FilterOption[] = [
  { value: 'on', label: 'Tracks credit score' },
  { value: 'off', label: 'No credit score' },
];

export const programYear = (program: Pick<Program, 'startDate'>) =>
  program.startDate ? new Date(program.startDate).getFullYear() : null;

export const matchesProgramFilters = (program: DirectoryProgram, filters: ProgramFilters): boolean => {
  const setup = resolveSetup(program.setup);
  if (filters.partnerId && program.partnerId !== filters.partnerId) return false;
  if (filters.year !== null && programYear(program) !== filters.year) return false;
  if (filters.templateId === NO_TEMPLATE && program.templateId) return false;
  if (filters.templateId && filters.templateId !== NO_TEMPLATE && program.templateId !== filters.templateId)
    return false;
  if (filters.savings && setup.savingsDestination !== filters.savings) return false;
  if (filters.credit && setup.creditScore !== (filters.credit === 'on')) return false;
  return true;
};

const byLabel = (a: FilterOption, b: FilterOption) => a.label.localeCompare(b.label);

export const programFilterOptions = (programs: DirectoryProgram[]): ProgramFilterOptions => {
  const partners = new Map<string, string>();
  const templates = new Map<string, string>();
  const years = new Set<number>();
  let untemplated = false;
  for (const program of programs) {
    partners.set(program.partnerId, program.partner?.name ?? 'Partner');
    if (program.templateId) templates.set(program.templateId, program.template?.name ?? 'Template');
    else untemplated = true;
    const year = programYear(program);
    if (year !== null) years.add(year);
  }
  return {
    partners: [...partners].map(([value, label]) => ({ value, label })).sort(byLabel),
    years: [...years].sort((a, b) => b - a).map((year) => ({ value: String(year), label: String(year) })),
    templates: [
      ...[...templates].map(([value, label]) => ({ value, label })).sort(byLabel),
      ...(untemplated && templates.size ? [{ value: NO_TEMPLATE, label: 'No template' }] : []),
    ],
  };
};

export const programFilterCount = (filters: ProgramFilters) =>
  Object.values(filters).filter((value) => value !== null).length;

export const programFilterChips = (filters: ProgramFilters, options: ProgramFilterOptions) => {
  const label = (list: FilterOption[], value: string) => list.find((option) => option.value === value)?.label ?? value;
  const chips: { key: ProgramFilterKey; label: string }[] = [];
  if (filters.partnerId) chips.push({ key: 'partnerId', label: label(options.partners, filters.partnerId) });
  if (filters.year !== null) chips.push({ key: 'year', label: String(filters.year) });
  if (filters.templateId) chips.push({ key: 'templateId', label: label(options.templates, filters.templateId) });
  if (filters.savings) chips.push({ key: 'savings', label: label(SAVINGS_FILTER_OPTIONS, filters.savings) });
  if (filters.credit) chips.push({ key: 'credit', label: label(CREDIT_FILTER_OPTIONS, filters.credit) });
  return chips;
};

export const withProgramFilter = (filters: ProgramFilters, key: ProgramFilterKey, value: string): ProgramFilters => {
  const next = value || null;
  if (key === 'year') return { ...filters, year: next === null ? null : Number(next) };
  return { ...filters, [key]: next } as ProgramFilters;
};
