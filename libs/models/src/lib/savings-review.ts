export type SavingsReviewState = 'none' | 'waiting' | 'confirmed' | 'rejected';

export type SavingsReviewEntry = {
  savedMoney: number | null;
  savingsRejectedAt?: Date | string | null;
};

const time = (value: Date | string) => new Date(value).getTime();

export const savingsReviewState = (
  entry: SavingsReviewEntry | null,
  documents: { createdAt: Date | string }[],
): SavingsReviewState => {
  if (entry?.savedMoney !== null && entry?.savedMoney !== undefined) return 'confirmed';
  const rejectedAt = entry?.savingsRejectedAt;
  if (rejectedAt && !documents.some(({ createdAt }) => time(createdAt) > time(rejectedAt))) return 'rejected';
  return documents.length ? 'waiting' : 'none';
};

export const SAVINGS_REVIEW_LABELS: Record<SavingsReviewState, string> = {
  none: 'No statement yet',
  waiting: 'Waiting for review',
  confirmed: 'Confirmed',
  rejected: 'Not accepted',
};
