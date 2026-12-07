import { MonthDates } from './program-months';
import { ProgramSetup } from './program-setup';
import {
  Checkpoint,
  Image,
  ParticipantPayment as PaymentRecord,
  Requirement,
  RequirementCompletion,
  User,
} from '@mas/prisma-client/browser';

export type TaskReviewCompletion = Pick<
  RequirementCompletion,
  'requirementId' | 'completedAt' | 'completedById' | 'verifiedAt'
> & {
  verifiedBy: Pick<User, 'id' | 'firstName' | 'lastName'> | null;
};

export type TaskReviewDocument = Pick<Image, 'id' | 'name' | 'type' | 'imageVerified' | 'createdAt'>;

export type TaskReviewCheckpoint = Pick<
  Checkpoint,
  | 'id'
  | 'name'
  | 'savedMoney'
  | 'reportedSavedMoney'
  | 'savingsConfirmedAt'
  | 'savingsRejectedAt'
  | 'creditScore'
  | 'application'
  | 'updatedAt'
> & {
  images: TaskReviewDocument[];
  savingsConfirmedBy: Pick<User, 'firstName' | 'lastName'> | null;
};

export type ProgramMonth = { name: string; number: number };

export type TaskReviewData = {
  startDate: Date | string | null;
  monthDates: MonthDates[];
  months: ProgramMonth[];
  requirements: Pick<
    Requirement,
    'id' | 'name' | 'dueAt' | 'month' | 'educationalContentId' | 'reminderDaysBefore' | 'requiresReview'
  >[];
  participants: (Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> & { requirementStatus: string[] } & {
    completions: TaskReviewCompletion[];
    checkpoints: TaskReviewCheckpoint[];
  })[];
};

export type FrequentTask = { id: string; name: string; educationalContentId: string | null };

export type SavedMonthlyPlan = {
  months: number;
  assignments: { requirementId: string; month: number | null }[];
  created: TaskReviewData['requirements'];
  removedRequirementIds: string[];
};

export type ParticipantPayment = Pick<
  PaymentRecord,
  | 'id'
  | 'createdAt'
  | 'userId'
  | 'amount'
  | 'paidAt'
  | 'checkNumber'
  | 'paidBy'
  | 'note'
  | 'notifiedAt'
  | 'proofViewedAt'
  | 'stage'
  | 'name'
> & { recordedBy: Pick<User, 'id' | 'firstName' | 'lastName'> | null; proofs: PaymentProofView[] };

export type PaymentProofView = { id: string; name: string; type: string };

export type MyPaymentRecord = Pick<
  PaymentRecord,
  'id' | 'amount' | 'paidAt' | 'checkNumber' | 'paidBy' | 'stage' | 'name'
> & {
  proofs: PaymentProofView[];
};

export type MyPayout = {
  savingsGoal: number | null;
  setup: ProgramSetup;
  payment: MyPaymentRecord | null;
  payments: MyPaymentRecord[];
};
