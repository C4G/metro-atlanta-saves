import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { validate } from 'class-validator';

jest.mock('@mas/backend-checkpoints', () => ({ CheckpointsService: class {} }));
jest.mock('@mas/backend-prisma', () => ({ PrismaService: class {} }));
jest.mock('@mas/backend-programs', () => ({ ProgramsService: class {} }));
jest.mock('@mas/backend-users', () => ({ UsersService: class {} }));
jest.mock('@mas/backend-requirements', () => ({ RequirementRemindersService: class {} }));
jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));
jest.mock('node:fs', () => ({
  ...jest.requireActual('node:fs'),
  unlink: jest.fn(),
  createReadStream: jest.fn(() => jest.requireActual('node:stream').Readable.from([])),
}));
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_5_MINUTES: '*/5 * * * *', EVERY_MINUTE: '* * * * *' },
}));
jest.mock('@mas/backend-shared', () => ({
  ...jest.requireActual('../../../shared/src/lib/util/validate-user-any-role'),
  ...jest.requireActual('../../../shared/src/lib/util/validate-user-is-admin-or-staff'),
  ...jest.requireActual('../../../shared/src/lib/util/decorator/role.decorator'),
  ...jest.requireActual('../../../shared/src/lib/util/guard/role.guard'),
  ManagedSessionGuard: class {},
  formatCurrency: { format: String },
  imageRelPath: (path: string) => `images/${path}`,
  imageAbsPath: (path: string) => `/uploads/${path}`,
}));
import { ManagedSessionGuard, RoleGuard } from '@mas/backend-shared';
import { UsersOnProgramsController } from './users-on-programs.controller';
import { UsersOnProgramsService } from './users-on-programs.service';
import { RecordPaymentDto } from './dto/record-payment.dto';

const enrolled = (overrides: Record<string, unknown> = {}) => ({
  usersOnPrograms: {
    findUnique: jest.fn().mockResolvedValue({ userId: 'person-1', totalAmountPaidOut: 0, paidDate: null }),
    update: jest.fn().mockReturnValue('update'),
  },
  requirement: { findUnique: jest.fn().mockResolvedValue({ programId: 'program-1' }) },
  program: {
    findUnique: jest.fn().mockResolvedValue({
      setup: { midPayouts: [{ month: 2, amount: 200, proof: true }], creditScore: true, creditBonusPayment: 'final' },
    }),
  },
  requirementCompletion: { upsert: jest.fn().mockResolvedValue({ requirementId: 'task-1' }) },
  participantPayment: {
    create: jest.fn().mockReturnValue('create'),
    findMany: jest.fn(),
    findUnique: jest.fn().mockResolvedValue(null),
    findFirst: jest
      .fn()
      .mockResolvedValue({ userId: 'person-1', amount: 1000, paidAt: new Date(), proofPath: 'old.jpg' }),
    update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'payment-1', ...data })),
  },
  $transaction: jest.fn().mockResolvedValue([{ id: 'payment-1' }]),
  ...overrides,
});

const mailer = (sendPaymentRecorded = jest.fn().mockResolvedValue(undefined)) => ({ sendPaymentRecorded });

const serviceWith = (prisma: object, mail: object = mailer()) =>
  new UsersOnProgramsService(prisma as never, {} as never, {} as never, mail as never);

describe('Staff task actions', () => {
  it('marks a task done for a participant and records who did it', async () => {
    const prisma = enrolled();
    await serviceWith(prisma).completeForParticipant('program-1', 'person-1', 'task-1', 'staff-1');
    expect(prisma.requirementCompletion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId: 'person-1', programId: 'program-1', requirementId: 'task-1', completedById: 'staff-1' },
        update: {},
      }),
    );
  });

  it('reviews a task the participant has not finished by completing it on their behalf', async () => {
    const prisma = enrolled();
    await serviceWith(prisma).verifyRequirement('program-1', 'person-1', 'task-1', 'staff-1', { verified: true });
    expect(prisma.requirementCompletion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ completedById: 'staff-1', verifiedById: 'staff-1' }),
      }),
    );
  });

  it('refuses to unreview a task that has no completion', async () => {
    await expect(
      serviceWith(enrolled()).verifyRequirement('program-1', 'person-1', 'task-1', 'staff-1', { verified: false }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects tasks from another program', async () => {
    const prisma = enrolled({ requirement: { findUnique: jest.fn().mockResolvedValue({ programId: 'other' }) } });
    await expect(
      serviceWith(prisma).completeForParticipant('program-1', 'person-1', 'task-1', 'staff-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.requirementCompletion.upsert).not.toHaveBeenCalled();
  });
});

describe('Participant payments', () => {
  const proof = { originalname: 'check.jpg', mimetype: 'image/jpeg', path: 'abc.jpg' } as Express.Multer.File;
  const body = { amount: '250.50', paidAt: '2026-11-02', checkNumber: ' 1042 ', paidBy: 'Frontline Housing' };

  it('stores the payment with its proof and adds it to the total paid out', async () => {
    const prisma = enrolled();
    await serviceWith(prisma).recordPayment('program-1', 'person-1', 'staff-1', body, [proof]);
    expect(prisma.participantPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amount: 250.5,
          checkNumber: '1042',
          proofs: { create: [{ name: 'check.jpg', type: 'image/jpeg', path: 'images/abc.jpg' }] },
          recordedById: 'staff-1',
          stage: 'final',
        }),
      }),
    );
    expect(prisma.usersOnPrograms.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ totalAmountPaidOut: { increment: 250.5 } }) }),
    );
  });

  it('saves the name staff give a payment', async () => {
    const prisma = enrolled();
    await serviceWith(prisma).recordPayment('program-1', 'person-1', 'staff-1', { ...body, name: ' First check ' }, [
      proof,
    ]);
    expect(prisma.participantPayment.create.mock.calls[0][0].data.name).toBe('First check');
  });

  it('records more than one payment for the same payout', async () => {
    const prisma = enrolled();
    const service = serviceWith(prisma);
    await service.recordPayment('program-1', 'person-1', 'staff-1', body, [proof]);
    await service.recordPayment('program-1', 'person-1', 'staff-1', body, [proof]);
    expect(prisma.participantPayment.create).toHaveBeenCalledTimes(2);
    expect(prisma.participantPayment.create.mock.calls[1][0].data.stage).toBe('final');
  });

  it('records a mid-program payout as its own stage, and refuses stages the program does not have', async () => {
    const prisma = enrolled();
    await serviceWith(prisma).recordPayment('program-1', 'person-1', 'staff-1', { ...body, stage: 'month-2' }, [proof]);
    expect(prisma.participantPayment.create.mock.calls[0][0].data.stage).toBe('month-2');

    await expect(
      serviceWith(enrolled()).recordPayment('program-1', 'person-1', 'staff-1', { ...body, stage: 'month-4' }, [proof]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('emails the participant and notes when they were told', async () => {
    const prisma = enrolled();
    prisma.participantPayment.findUnique.mockResolvedValueOnce({
      amount: 1000,
      paidAt: new Date('2026-11-12T17:00:00Z'),
      programId: 'program-1',
      user: { email: 'jordan@example.org', firstName: 'Jordan' },
      program: { name: 'Pilot' },
    });
    const mail = mailer();
    const payment = await serviceWith(prisma, mail).recordPayment('program-1', 'person-1', 'staff-1', body, [proof]);
    expect(mail.sendPaymentRecorded).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'jordan@example.org', programName: 'Pilot', amount: 1000 }),
    );
    expect(payment).toEqual(expect.objectContaining({ notifiedAt: expect.any(Date) }));
  });

  it('keeps the payment when the email cannot be sent', async () => {
    const prisma = enrolled();
    prisma.participantPayment.findUnique.mockResolvedValueOnce({
      amount: 1000,
      paidAt: new Date(),
      programId: 'program-1',
      user: { email: 'jordan@example.org', firstName: 'Jordan' },
      program: { name: 'Pilot' },
    });
    const payment = await serviceWith(
      prisma,
      mailer(jest.fn().mockRejectedValue(new Error('smtp down'))),
    ).recordPayment('program-1', 'person-1', 'staff-1', body, [proof]);
    expect(payment).toEqual({ id: 'payment-1' });
    expect(prisma.participantPayment.update).not.toHaveBeenCalled();
  });

  it('moves the total paid out by the change when staff edit the amount', async () => {
    const prisma = enrolled();
    await serviceWith(prisma).updatePayment('program-1', 'payment-1', { amount: '1200' });
    expect(prisma.usersOnPrograms.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ totalAmountPaidOut: { increment: 200 } }) }),
    );
  });

  it('adds more proof and asks the participant to look again', async () => {
    const prisma = enrolled({ paymentProof: { count: jest.fn().mockResolvedValue(1) } });
    const second = { ...proof, originalname: 'receipt.pdf', mimetype: 'application/pdf', path: 'def.pdf' };
    await serviceWith(prisma).addPaymentProofs('program-1', 'payment-1', [proof, second]);
    expect(prisma.participantPayment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          proofs: {
            create: [
              { name: 'check.jpg', type: 'image/jpeg', path: 'images/abc.jpg' },
              { name: 'receipt.pdf', type: 'application/pdf', path: 'images/def.pdf' },
            ],
          },
          proofViewedAt: null,
        },
      }),
    );
  });

  it('allows up to ten proof files on a payment', async () => {
    const prisma = enrolled({ paymentProof: { count: jest.fn().mockResolvedValue(9) } });
    await expect(serviceWith(prisma).addPaymentProofs('program-1', 'payment-1', [proof, proof])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.participantPayment.update).not.toHaveBeenCalled();
  });

  it('removes a proof but always keeps at least one', async () => {
    const remove = jest.fn().mockResolvedValue({});
    const findMany = jest.fn().mockResolvedValue([
      { id: 'proof-1', path: 'images/a.jpg' },
      { id: 'proof-2', path: 'images/b.jpg' },
    ]);
    const prisma = enrolled({ paymentProof: { findMany, delete: remove } });
    Object.assign(prisma.participantPayment, { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'payment-1' }) });
    await serviceWith(prisma).removePaymentProof('program-1', 'payment-1', 'proof-2');
    expect(remove).toHaveBeenCalledWith({ where: { id: 'proof-2' } });

    findMany.mockResolvedValue([{ id: 'proof-1', path: 'images/a.jpg' }]);
    remove.mockClear();
    await expect(serviceWith(prisma).removePaymentProof('program-1', 'payment-1', 'proof-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(remove).not.toHaveBeenCalled();
  });

  it('shows participants their own payout and goal only when they are in the program', async () => {
    const prisma = enrolled({
      usersOnPrograms: {
        findUnique: jest.fn().mockResolvedValue({ program: { savingsGoal: 1000, setup: null } }),
        update: jest.fn(),
      },
    });
    const midPayment = { id: 'payment-2', stage: 'month-2', amount: 200 };
    prisma.participantPayment.findMany.mockResolvedValue([midPayment]);
    await expect(serviceWith(prisma).getMyPayout('program-1', 'person-1')).resolves.toEqual({
      savingsGoal: 1000,
      setup: expect.objectContaining({ creditScore: true, midPayouts: [] }),
      payment: null,
      payments: [midPayment],
    });
    prisma.usersOnPrograms.findUnique.mockResolvedValue(null);
    await expect(serviceWith(prisma).getMyPayout('program-1', 'person-1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('notes the first time a participant opens their proof', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      name: 'check.jpg',
      type: 'image/jpeg',
      path: 'images/abc.jpg',
      payment: { id: 'payment-1', proofViewedAt: null },
    });
    const prisma = enrolled({ paymentProof: { findFirst } });
    await serviceWith(prisma).getMyPayoutProof('program-1', 'person-1', 'proof-1');
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'proof-1', payment: { programId: 'program-1', userId: 'person-1' } } }),
    );
    expect(prisma.participantPayment.update).toHaveBeenCalledWith({
      where: { id: 'payment-1' },
      data: { proofViewedAt: expect.any(Date) },
    });
  });

  it('refuses payments for people outside the program', async () => {
    const prisma = enrolled({ usersOnPrograms: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn() } });
    await expect(
      serviceWith(prisma).recordPayment('program-1', 'person-1', 'staff-1', body, [proof]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([{ amount: '0' }, { amount: '-5' }, { amount: '12.345' }, { amount: 'ten' }, { paidAt: 'soon' }])(
    'validates the payment form %p',
    async (overrides) => {
      const dto = Object.assign(new RecordPaymentDto(), body, overrides);
      expect((await validate(dto)).length).toBeGreaterThan(0);
    },
  );

  it('requires a photo of the check', async () => {
    const controller = new UsersOnProgramsController({} as never, {} as never, {} as never);
    await expect(
      controller.recordPayment({ user: { id: 'staff-1' } } as never, 'program-1', 'person-1', body),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks staff from other partners', async () => {
    const record = jest.fn();
    const controller = new UsersOnProgramsController(
      { recordPayment: record } as never,
      { findOne: jest.fn().mockResolvedValue({ partnerId: 'partner-1' }) } as never,
      {} as never,
    );
    await expect(
      controller.recordPayment(
        { user: { id: 'staff-1', role: 'Partner_Staff', partnerId: 'partner-2' } } as never,
        'program-1',
        'person-1',
        body,
        [{ ...proof, path: '/tmp/none' }],
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(record).not.toHaveBeenCalled();
  });

  it.each([
    'completeForParticipant',
    'uncompleteForParticipant',
    'getPayments',
    'recordPayment',
    'updatePayment',
    'addPaymentProofs',
    'removePaymentProof',
    'getPaymentProof',
  ] as const)('guards %s with session and staff roles', (method) => {
    expect(Reflect.getMetadata(GUARDS_METADATA, UsersOnProgramsController.prototype[method])).toEqual([
      ManagedSessionGuard,
      RoleGuard,
    ]);
  });
});
