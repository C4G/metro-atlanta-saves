import { BadRequestException, UnauthorizedException } from '@nestjs/common';

jest.mock('@mas/backend-checkpoints', () => ({ CheckpointsService: class CheckpointsService {} }));
jest.mock('@mas/backend-prisma', () => ({ PrismaService: class PrismaService {} }));
jest.mock('@mas/backend-requirements', () => ({
  RequirementRemindersService: class RequirementRemindersService {},
}));
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_5_MINUTES: '*/5 * * * *', EVERY_MINUTE: '* * * * *' },
}));
jest.mock('@mas/backend-shared', () => ({ formatCurrency: { format: (value: number) => String(value) } }));
jest.mock('@mas/models', () => ({}));

import { UsersOnProgramsService } from './users-on-programs.service';

describe('UsersOnProgramsService requirement actions', () => {
  const findEnrollment = jest.fn();
  const findRequirement = jest.fn();
  const upsertCompletion = jest.fn();
  const deleteCompletions = jest.fn();
  const findManyUsersOnPrograms = jest.fn();
  const getTotalAmountSaved = jest.fn();
  const reconcileUserProgram = jest.fn();
  const userFindFirst = jest.fn();
  const findAllyOnProgram = jest.fn();
  const createUserOnProgram = jest.fn();
  const findCheckpointNames = jest.fn();
  const createCheckpoints = jest.fn();
  const removeLegacyStatus = jest.fn();
  const findManyPrograms = jest.fn();
  const findCompletions = jest.fn();
  const createCompletions = jest.fn();
  const findCheckpoints = jest.fn();
  const findFormer = jest.fn();
  const upsertFormer = jest.fn();
  const deleteFormer = jest.fn();
  const deleteUserOnProgram = jest.fn();

  let service: UsersOnProgramsService;

  beforeEach(() => {
    jest.resetAllMocks();
    removeLegacyStatus.mockResolvedValue(1);
    findCompletions.mockResolvedValue([]);
    findCheckpoints.mockResolvedValue([]);
    createCompletions.mockResolvedValue({ count: 0 });
    service = new UsersOnProgramsService(
      {
        usersOnPrograms: {
          findUnique: findEnrollment,
          findMany: findManyUsersOnPrograms,
          create: createUserOnProgram,
          delete: deleteUserOnProgram,
        },
        formerParticipant: { findUnique: findFormer, upsert: upsertFormer, delete: deleteFormer },
        program: { findMany: findManyPrograms },
        requirement: { findUnique: findRequirement },
        requirementCompletion: {
          upsert: upsertCompletion,
          deleteMany: deleteCompletions,
          findMany: findCompletions,
          createMany: createCompletions,
        },
        user: { findFirst: userFindFirst },
        alliesOnPrograms: { findUnique: findAllyOnProgram },
        checkpointName: { findMany: findCheckpointNames },
        checkpoint: { createMany: createCheckpoints, findMany: findCheckpoints },
        $executeRaw: removeLegacyStatus,
        $transaction: jest.fn((operations) => Promise.all(operations)),
      } as any,
      { getTotalAmountSaved } as any,
      { reconcileUserProgram } as any,
      {} as any,
    );
  });

  it('records an action completion once and returns its persisted timestamp', async () => {
    const completedAt = new Date('2026-10-12T18:30:00.000Z');
    findEnrollment.mockResolvedValue({ userId: 'learner-1' });
    findRequirement.mockResolvedValue({ programId: 'program-1', actionInstructions: 'Attend the meetup.' });
    upsertCompletion.mockResolvedValue({ requirementId: 'requirement-1', completedAt });

    await expect(service.completeRequirement('learner-1', 'program-1', 'requirement-1')).resolves.toEqual({
      requirementId: 'requirement-1',
      completedAt,
    });

    expect(upsertCompletion).toHaveBeenCalledWith({
      where: {
        userId_programId_requirementId: {
          userId: 'learner-1',
          programId: 'program-1',
          requirementId: 'requirement-1',
        },
      },
      create: { userId: 'learner-1', programId: 'program-1', requirementId: 'requirement-1' },
      update: {},
      select: { requirementId: true, completedAt: true },
    });
  });

  it('undoes only the enrolled participant’s action completion', async () => {
    findEnrollment.mockResolvedValue({ requirementStatus: [] });
    findRequirement.mockResolvedValue({ programId: 'program-1', actionInstructions: 'Attend.' });
    await service.uncompleteRequirement('learner-1', 'program-1', 'requirement-1');
    expect(deleteCompletions).toHaveBeenCalledWith({
      where: { userId: 'learner-1', programId: 'program-1', requirementId: 'requirement-1' },
    });
  });

  it('unchecks a migrated non-action requirement through the join table', async () => {
    findEnrollment.mockResolvedValue({ requirementStatus: ['requirement-1', 'keep-this'] });
    findRequirement.mockResolvedValue({ programId: 'program-1', actionInstructions: null });
    await service.uncompleteRequirement('learner-1', 'program-1', 'requirement-1');
    expect(removeLegacyStatus).not.toHaveBeenCalled();
    expect(deleteCompletions).toHaveBeenCalledWith({
      where: { userId: 'learner-1', programId: 'program-1', requirementId: 'requirement-1' },
    });
  });

  it.each([null, '', '   '])('allows completion without action instructions: %s', async (actionInstructions) => {
    findEnrollment.mockResolvedValue({ userId: 'learner-1', requirementStatus: [] });
    findRequirement.mockResolvedValue({ programId: 'program-1', actionInstructions });
    await service.completeRequirement('learner-1', 'program-1', 'requirement-1');
    expect(upsertCompletion).toHaveBeenCalled();
  });

  it.each([
    ['missing', null, []],
    ['another program', { programId: 'program-2', actionInstructions: 'Attend.' }, []],
  ])('rejects undo for %s requirements', async (_label, requirement, requirementStatus) => {
    findEnrollment.mockResolvedValue({ requirementStatus });
    findRequirement.mockResolvedValue(requirement);
    await expect(service.uncompleteRequirement('learner-1', 'program-1', 'requirement-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(deleteCompletions).not.toHaveBeenCalled();
  });

  it('allows participant writes to a previously staff-managed requirement', async () => {
    findEnrollment.mockResolvedValue({ userId: 'learner-1', requirementStatus: ['requirement-1'] });
    findRequirement.mockResolvedValue({ programId: 'program-1', actionInstructions: 'Attend.' });
    await service.completeRequirement('learner-1', 'program-1', 'requirement-1');
    expect(upsertCompletion).toHaveBeenCalled();
  });

  it('rejects undo for a participant outside the program', async () => {
    findEnrollment.mockResolvedValue(null);
    await expect(service.uncompleteRequirement('learner-1', 'program-1', 'requirement-1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(deleteCompletions).not.toHaveBeenCalled();
  });

  it('rejects learners who are not enrolled before looking up the requirement', async () => {
    findEnrollment.mockResolvedValue(null);

    await expect(service.completeRequirement('learner-1', 'program-1', 'requirement-1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(findRequirement).not.toHaveBeenCalled();
    expect(upsertCompletion).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing requirement', null],
    ['a requirement from another program', { programId: 'program-2', actionInstructions: 'Attend the meetup.' }],
  ])('rejects %s', async (_description, requirement) => {
    findEnrollment.mockResolvedValue({ userId: 'learner-1' });
    findRequirement.mockResolvedValue(requirement);

    await expect(service.completeRequirement('learner-1', 'program-1', 'requirement-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(upsertCompletion).not.toHaveBeenCalled();
  });

  it('uses timestamped completions as the source of truth', async () => {
    findManyUsersOnPrograms.mockResolvedValue([
      {
        userId: 'learner-1',
        programId: 'program-1',
        requirementStatus: ['legacy-requirement', 'shared-requirement'],
        user: { firstName: 'Learner', lastName: 'One' },
      },
    ]);
    findCompletions.mockResolvedValue([
      { userId: 'learner-1', requirementId: 'action-requirement' },
      { userId: 'learner-1', requirementId: 'shared-requirement' },
      { userId: 'learner-2', requirementId: 'other-requirement' },
    ]);
    getTotalAmountSaved.mockResolvedValue({ 'learner-1': 250 });

    const result = await service.getUsersOnPrograms('program-1');

    expect(result[0].completedRequirementIds).toEqual(['action-requirement', 'shared-requirement']);
    expect(result[0].totalAmountSaved).toBe(250);
  });

  it('returns due requirements only from programs in which the participant is enrolled', async () => {
    const dueAt = new Date('2026-10-20T23:59:00.000Z');
    findManyUsersOnPrograms.mockResolvedValue([
      {
        program: {
          id: 'program-1',
          name: 'Savings foundations',
          Requirement: [
            { id: 'requirement-1', name: 'Create a budget', dueAt, actionInstructions: 'Upload your budget.' },
          ],
        },
        requirementStatus: [],
      },
    ]);
    findCompletions.mockResolvedValue([{ programId: 'program-1', requirementId: 'requirement-1' }]);

    await expect(service.getParticipantRequirements('learner-1')).resolves.toEqual([
      {
        id: 'requirement-1',
        name: 'Create a budget',
        programId: 'program-1',
        programName: 'Savings foundations',
        dueAt,
        isCompleted: true,
        canComplete: true,
        isEnrolled: true,
      },
    ]);
    expect(findManyUsersOnPrograms).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'learner-1' } }));
    expect(findManyPrograms).not.toHaveBeenCalled();
  });

  it.each<{ role: 'Administrator' | 'Partner_Staff'; partnerId: string | null; where: object }>([
    { role: 'Administrator', partnerId: null, where: { isTemplate: false, id: { notIn: ['program-1'] } } },
    {
      role: 'Partner_Staff',
      partnerId: 'partner-1',
      where: { partnerId: 'partner-1', isTemplate: false, id: { notIn: ['program-1'] } },
    },
  ])('adds read-only requirements from programs managed by $role', async ({ role, partnerId, where }) => {
    const dueAt = new Date('2026-10-20T23:59:00.000Z');
    findManyUsersOnPrograms.mockResolvedValue([
      {
        program: { id: 'program-1', name: 'Savings foundations', Requirement: [] },
        requirementCompletions: [],
        requirementStatus: [],
      },
    ]);
    findManyPrograms.mockResolvedValue([
      {
        id: 'program-2',
        name: 'Credit builders',
        Requirement: [{ id: 'requirement-2', name: 'Pull a report', dueAt }],
      },
    ]);

    await expect(service.getParticipantRequirements('staff-1', { role, partnerId })).resolves.toEqual([
      {
        id: 'requirement-2',
        name: 'Pull a report',
        programId: 'program-2',
        programName: 'Credit builders',
        dueAt,
        isCompleted: false,
        canComplete: false,
        isEnrolled: false,
      },
    ]);
    expect(findManyPrograms).toHaveBeenCalledWith(expect.objectContaining({ where }));
  });

  it('does not add managed programs for partner staff without a partner', async () => {
    findManyUsersOnPrograms.mockResolvedValue([]);

    await expect(
      service.getParticipantRequirements('staff-1', { role: 'Partner_Staff', partnerId: null }),
    ).resolves.toEqual([]);
    expect(findManyPrograms).not.toHaveBeenCalled();
  });

  it('reconciles requirement reminders after a learner enrolls', async () => {
    userFindFirst.mockResolvedValue({ id: 'learner-1' });
    findAllyOnProgram.mockResolvedValue(null);
    findEnrollment.mockResolvedValue(null);
    createUserOnProgram.mockResolvedValue({
      userId: 'learner-1',
      programId: 'program-1',
      requirementStatus: [],
      user: { email: 'learner@example.com', firstName: 'Sam', lastName: 'Learner' },
    });
    findCheckpointNames.mockResolvedValue([{ name: 'Initial Deposit' }]);
    createCheckpoints.mockResolvedValue({ count: 1 });

    await service.addUsersOnPrograms({ userId: 'learner-1', programId: 'program-1' } as any);

    expect(reconcileUserProgram).toHaveBeenCalledWith('program-1', 'learner-1');
  });

  it('brings back kept monthly updates and tasks when someone is added again', async () => {
    userFindFirst.mockResolvedValue({ id: 'learner-1' });
    findAllyOnProgram.mockResolvedValue(null);
    findEnrollment.mockResolvedValue(null);
    createUserOnProgram.mockResolvedValue({
      userId: 'learner-1',
      programId: 'program-1',
      user: { email: 'learner@example.com', firstName: 'Sam', lastName: 'Learner' },
    });
    findCheckpointNames.mockResolvedValue([{ name: 'Month 1' }, { name: 'Month 2' }]);
    findCheckpoints.mockResolvedValue([{ name: 'Month 1' }]);
    findCompletions.mockResolvedValue([{ requirementId: 'task-1' }]);
    createCheckpoints.mockResolvedValue({ count: 1 });

    const result = await service.addUsersOnPrograms({ userId: 'learner-1', programId: 'program-1' } as any);

    expect(createCheckpoints).toHaveBeenCalledWith({
      data: [{ userId: 'learner-1', programId: 'program-1', name: 'Month 2' }],
    });
    expect(result.requirementStatus).toEqual(['task-1']);
  });

  it('keeps enrollment details when someone is removed', async () => {
    findEnrollment.mockResolvedValue({
      userId: 'learner-1',
      programId: 'program-1',
      createdAt: new Date(),
      updatedAt: new Date(),
      jobTitle: 'Cashier',
      annualIncome: 32000,
    });
    deleteUserOnProgram.mockResolvedValue({ userId: 'learner-1', user: { firstName: 'Sam', lastName: 'Learner' } });

    await service.deleteUsersOnPrograms('learner-1', 'program-1');

    const details = expect.objectContaining({ jobTitle: 'Cashier', annualIncome: 32000, birthdate: null });
    expect(upsertFormer).toHaveBeenCalledWith({
      where: { userId_programId: { userId: 'learner-1', programId: 'program-1' } },
      create: { userId: 'learner-1', programId: 'program-1', details },
      update: { details, removedAt: expect.any(Date) },
    });
  });

  it('brings back enrollment details when someone is added again', async () => {
    userFindFirst.mockResolvedValue({ id: 'learner-1' });
    findAllyOnProgram.mockResolvedValue(null);
    findEnrollment.mockResolvedValue(null);
    findFormer.mockResolvedValue({
      details: { jobTitle: 'Cashier', placeOfEmployment: 'Kroger', annualIncome: 32000, birthdate: null },
    });
    createUserOnProgram.mockResolvedValue({
      userId: 'learner-1',
      programId: 'program-1',
      user: { email: 'learner@example.com', firstName: 'Sam', lastName: 'Learner' },
    });
    findCheckpointNames.mockResolvedValue([]);
    createCheckpoints.mockResolvedValue({ count: 0 });

    await service.addUsersOnPrograms({ userId: 'learner-1', programId: 'program-1', placeOfEmployment: 'Home Depot' });

    expect(createUserOnProgram).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          jobTitle: 'Cashier',
          placeOfEmployment: 'Home Depot',
          annualIncome: 32000,
          userId: 'learner-1',
          programId: 'program-1',
        },
      }),
    );
    expect(deleteFormer).toHaveBeenCalledWith({
      where: { userId_programId: { userId: 'learner-1', programId: 'program-1' } },
    });
  });
});
