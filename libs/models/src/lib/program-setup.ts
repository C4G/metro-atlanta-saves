import { MonthDates } from './program-months';
export type SavingsRule = 'monthly' | 'total';
export type SavingsDestination = 'savings' | 'brokerage';
export type MatchRule = 'saved' | 'goal';
export type CreditBonusPayment = 'final' | 'separate';
export type CheckinRule = 'required' | 'optional';
export type SessionFormat = 'in_person' | 'hybrid';

export type MidPayout = { month: number; amount: number; proof: boolean };

export type ProgramSetup = {
  savingsRule: SavingsRule;
  savingsAmount: number;
  savingsDestination: SavingsDestination;
  creditScore: boolean;
  creditBonus: { amount: number; points: number } | null;
  creditBonusPayment: CreditBonusPayment;
  income: boolean;
  matchRule: MatchRule;
  matchCap: number;
  midPayouts: MidPayout[];
  checkins: CheckinRule;
  sessionFormat: SessionFormat;
};

export const DEFAULT_PROGRAM_SETUP: ProgramSetup = {
  savingsRule: 'monthly',
  savingsAmount: 100,
  savingsDestination: 'savings',
  creditScore: true,
  creditBonus: { amount: 100, points: 30 },
  creditBonusPayment: 'final',
  income: false,
  matchRule: 'saved',
  matchCap: 600,
  midPayouts: [],
  checkins: 'required',
  sessionFormat: 'in_person',
};

export const DEFAULT_PROGRAM_MONTHS = 6;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';
const oneOf =
  <T extends string>(...options: T[]) =>
  (value: unknown): value is T =>
    options.some((option) => option === value);
const isCreditBonus = (value: unknown): value is { amount: number; points: number } =>
  isRecord(value) && isNumber(value['amount']) && isNumber(value['points']);
const isMidPayout = (value: unknown): value is MidPayout =>
  isRecord(value) && isNumber(value['month']) && isNumber(value['amount']) && isFlag(value['proof']);
const numberOrNull = (value: unknown) => (isNumber(value) ? value : null);
const textOrNull = (value: unknown) => (isText(value) ? value : null);
const listOf = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);

const pick = <T>(
  saved: Record<string, unknown>,
  key: keyof ProgramSetup,
  valid: (value: unknown) => value is T,
  fallback: T,
) => {
  const value = saved[key];
  return valid(value) ? value : fallback;
};

export const resolveSetup = (value: unknown): ProgramSetup => {
  const saved = isRecord(value) ? value : {};
  const defaults = DEFAULT_PROGRAM_SETUP;
  const creditScore = pick(saved, 'creditScore', isFlag, defaults.creditScore);
  const creditBonus =
    saved['creditBonus'] === null ? null : pick(saved, 'creditBonus', isCreditBonus, defaults.creditBonus);
  const midPayouts = Array.isArray(saved['midPayouts']) ? saved['midPayouts'].filter(isMidPayout) : [];
  return {
    savingsRule: pick(saved, 'savingsRule', oneOf<SavingsRule>('monthly', 'total'), defaults.savingsRule),
    savingsAmount: pick(saved, 'savingsAmount', isNumber, defaults.savingsAmount),
    savingsDestination: pick(
      saved,
      'savingsDestination',
      oneOf<SavingsDestination>('savings', 'brokerage'),
      defaults.savingsDestination,
    ),
    creditScore,
    creditBonus: creditScore && creditBonus ? { amount: creditBonus.amount, points: creditBonus.points } : null,
    creditBonusPayment: pick(
      saved,
      'creditBonusPayment',
      oneOf<CreditBonusPayment>('final', 'separate'),
      defaults.creditBonusPayment,
    ),
    income: pick(saved, 'income', isFlag, defaults.income),
    matchRule: pick(saved, 'matchRule', oneOf<MatchRule>('saved', 'goal'), defaults.matchRule),
    matchCap: pick(saved, 'matchCap', isNumber, defaults.matchCap),
    midPayouts: midPayouts
      .map(({ month, amount, proof }) => ({ month, amount, proof }))
      .sort((a, b) => a.month - b.month),
    checkins: pick(saved, 'checkins', oneOf<CheckinRule>('required', 'optional'), defaults.checkins),
    sessionFormat: pick(saved, 'sessionFormat', oneOf<SessionFormat>('in_person', 'hybrid'), defaults.sessionFormat),
  };
};

export const copySetup = (setup: ProgramSetup): ProgramSetup => ({
  ...setup,
  creditBonus: setup.creditBonus ? { ...setup.creditBonus } : null,
  midPayouts: setup.midPayouts.map((payout) => ({ ...payout })),
});

export const savingsGoalFor = (setup: ProgramSetup, months: number) =>
  setup.savingsRule === 'monthly' ? setup.savingsAmount * Math.max(months, 1) : setup.savingsAmount;

export const FINAL_STAGE = 'final';
export const CREDIT_BONUS_STAGE = 'credit-bonus';

export type PayoutStage = { key: string; label: string; month: number | null; amount: number | null; proof: boolean };

export const midStageKey = (month: number) => `month-${month}`;

export const payoutStages = (setup: ProgramSetup): PayoutStage[] => [
  ...setup.midPayouts.map((payout) => ({
    key: midStageKey(payout.month),
    label: `After month ${payout.month}`,
    month: payout.month,
    amount: payout.amount,
    proof: payout.proof,
  })),
  { key: FINAL_STAGE, label: 'At graduation', month: null, amount: null, proof: false },
  ...(setup.creditScore && setup.creditBonus && setup.creditBonusPayment === 'separate'
    ? [{ key: CREDIT_BONUS_STAGE, label: 'Credit bonus', month: null, amount: setup.creditBonus.amount, proof: false }]
    : []),
];

export const payoutCountLabel = (setup: ProgramSetup) => {
  const count = payoutStages(setup).length;
  return count === 1 ? '1 payout' : count + ' payouts';
};

const knownStageLabel = (stage: string) => {
  if (stage === FINAL_STAGE) return 'At graduation';
  if (stage === CREDIT_BONUS_STAGE) return 'Credit bonus';
  const month = /^month-(\d+)$/.exec(stage)?.[1];
  return month ? `After month ${month}` : 'Payout';
};

export const stageLabel = (setup: ProgramSetup, stage: string) =>
  payoutStages(setup).find(({ key }) => key === stage)?.label ?? knownStageLabel(stage);

export const paymentLabel = (setup: ProgramSetup, payment: { name?: string | null; stage?: string | null }) =>
  payment.name?.trim() || stageLabel(setup, payment.stage ?? FINAL_STAGE);

export const finalPayoutCap = (setup: ProgramSetup) =>
  Math.max(setup.matchCap - setup.midPayouts.reduce((sum, payout) => sum + payout.amount, 0), 0);

export type ProgramWorkshop = string;

export type TemplateTask = {
  month: number;
  name: string;
  dueDay: number | null;
  reminderDaysBefore: number | null;
  requiresReview: boolean;
  educationalContentId: string | null;
};

export type TemplateSession = {
  month: number;
  name: string;
  day: number;
  startTime: string;
  endTime: string;
  timeZone: string;
  place: string | null;
  link: string | null;
  reminderDaysBefore: number | null;
};

export const templateTasksFrom = (value: unknown): TemplateTask[] =>
  listOf(value).flatMap((task) => {
    const { month, name } = task;
    if (!isNumber(month) || !isText(name)) return [];
    return [
      {
        month,
        name,
        dueDay: numberOrNull(task['dueDay']),
        reminderDaysBefore: numberOrNull(task['reminderDaysBefore']),
        requiresReview: task['requiresReview'] !== false,
        educationalContentId: textOrNull(task['educationalContentId']),
      },
    ];
  });

export const templateSessionsFrom = (value: unknown): TemplateSession[] =>
  listOf(value).flatMap((session) => {
    const { month, name, day, startTime, endTime, timeZone } = session;
    if (
      !isNumber(month) ||
      !isText(name) ||
      !isNumber(day) ||
      !isText(startTime) ||
      !isText(endTime) ||
      !isText(timeZone)
    )
      return [];
    return [
      {
        month,
        name,
        day,
        startTime,
        endTime,
        timeZone,
        place: textOrNull(session['place']),
        link: textOrNull(session['link']),
        reminderDaysBefore: numberOrNull(session['reminderDaysBefore']),
      },
    ];
  });

export type ProgramTemplateView = {
  id: string;
  name: string;
  description: string | null;
  months: number;
  startDate: string | null;
  monthDates: MonthDates[] | null;
  setup: ProgramSetup;
  workshops: string[];
  tasks: TemplateTask[];
  sessions: TemplateSession[];
  usedBy: number;
  updatedAt: string;
  updatedBy: string | null;
};

export type ParticipantCheckinView = {
  id: string;
  month: number;
  date: string;
  note: string;
  createdBy: string | null;
};

export type ParticipantTrackerView = {
  workshops: { name: string; attendedAt: string | null }[];
  checkins: ParticipantCheckinView[];
};
