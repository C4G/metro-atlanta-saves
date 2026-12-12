import { Prisma } from '@mas/prisma-client/browser';

export type UserOnProgramAgg = Prisma.UsersOnProgramsGetPayload<{
  include: {
    user: {
      select: { firstName: true; lastName: true };
    };
    program: {
      select: { name: true; Requirement: { include: { EducationalContent: true } } };
    };
  };
}> & {
  requirementCompletions: Prisma.RequirementCompletionGetPayload<{
    select: { requirementId: true; completedAt: true };
  }>[];
  checkpoints: Prisma.CheckpointGetPayload<{ include: { checkpointName: true; images: true } }>[];
};
