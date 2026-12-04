import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CheckpointsService } from './checkpoints.service';
import { ConfirmSavingsDto } from './dto/confirm-savings.dto';

jest.mock('@mas/backend-prisma', () => ({ PrismaService: class {} }));
jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));

describe('Participant monthly progress', () => {
  const enrollment = jest.fn();
  const entries = jest.fn();
  const update = jest.fn();
  const create = jest.fn();
  const transaction = jest.fn();
  let service: CheckpointsService;
  const body = { creditScore: 640, application: ' Made progress ' };
  beforeEach(() => {
    jest.resetAllMocks();
    const tx = { usersOnPrograms: { findUnique: enrollment }, checkpoint: { findMany: entries, update, create } };
    transaction.mockImplementation((callback) => callback(tx));
    service = new CheckpointsService({ ...tx, $transaction: transaction } as never, {} as never);
    enrollment.mockResolvedValue({ program: { checkpointNames: [{ name: 'Month 3', type: 'Savings' }] } });
    entries.mockResolvedValue([]);
  });

  it('updates the enrolled participant’s existing blank month instead of creating another entry', async () => {
    entries.mockResolvedValue([{ id: 'existing-month', images: [] }]);
    await service.saveParticipantProgress('participant-1', 'program-1', 'Month 3', body);
    expect(enrollment).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId_programId: { userId: 'participant-1', programId: 'program-1' } } }),
    );
    expect(entries).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'participant-1', programId: 'program-1', name: 'Month 3' } }),
    );
    expect(update).toHaveBeenCalledWith({
      where: { id: 'existing-month' },
      data: { creditScore: 640, application: 'Made progress' },
      include: { images: true },
    });
    expect(create).not.toHaveBeenCalled();
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
  });

  it('creates a missing configured month for the signed-in participant', async () => {
    await service.saveParticipantProgress('participant-1', 'program-1', 'Month 3', {
      savedMoney: 500,
    } as never);
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'participant-1',
        programId: 'program-1',
        name: 'Month 3',
        creditScore: null,
        application: null,
      },
      include: { images: true },
    });
  });

  it('creates a receipt-only month without inventing savings, a credit score, or notes', async () => {
    await service.ensureParticipantReceiptMonth('participant-1', 'program-1', 'Month 3');
    expect(create).toHaveBeenCalledWith({
      data: { name: 'Month 3', programId: 'program-1', userId: 'participant-1' },
      include: { images: true },
    });
  });
  it('reuses existing progress untouched for receipt uploads', async () => {
    const existing = { id: 'existing', savedMoney: 200, images: [] };
    entries.mockResolvedValue([existing]);
    expect(await service.ensureParticipantReceiptMonth('participant-1', 'program-1', 'Month 3')).toEqual(existing);
    expect(update).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects receipt setup for unconfigured months or unenrolled participants', async () => {
    enrollment.mockResolvedValue(null);
    await expect(
      service.ensureParticipantReceiptMonth('participant-1', 'other-program', 'Month 3'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    enrollment.mockResolvedValue({ program: { checkpointNames: [] } });
    await expect(
      service.ensureParticipantReceiptMonth('participant-1', 'program-1', 'Month 99'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects access outside the participant’s enrollment', async () => {
    enrollment.mockResolvedValue(null);
    await expect(service.getParticipantProgress('participant-1', 'other-program')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.saveParticipantProgress('participant-1', 'other-program', 'Month 3', body),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects a month that is not configured for the program', async () => {
    enrollment.mockResolvedValue({ program: { checkpointNames: [] } });
    await expect(
      service.saveParticipantProgress('participant-1', 'program-1', 'Month 99', body),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('does not overwrite verified progress', async () => {
    entries.mockResolvedValue([{ id: 'verified-month', images: [{ imageVerified: true }] }]);
    await expect(service.saveParticipantProgress('participant-1', 'program-1', 'Month 3', body)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('retries serialization conflicts to avoid concurrent duplicate entries', async () => {
    transaction.mockRejectedValueOnce({ code: 'P2034' });
    await service.saveParticipantProgress('participant-1', 'program-1', 'Month 3', body);
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it.each([new Error('database credentials and SQL'), { code: 'P2034', message: 'serialization details' }])(
    'hides unexpected database failures after bounded retries',
    async (error) => {
      transaction.mockRejectedValue(error);
      await expect(service.saveParticipantProgress('participant-1', 'program-1', 'Month 3', body)).rejects.toThrow(
        'We could not save your progress. Please try again.',
      );
      expect(transaction.mock.calls.length).toBeLessThanOrEqual(3);
    },
  );

  it.each([-1, 1.001, NaN, Infinity, 2_000_000])('rejects a staff savings amount of %s', async (savedMoney) => {
    const dto = Object.assign(new ConfirmSavingsDto(), { savedMoney });
    expect((await validate(dto)).some((error) => error.property === 'savedMoney')).toBe(true);
  });

  it('accepts a staff savings amount of zero', async () => {
    expect(await validate(Object.assign(new ConfirmSavingsDto(), { savedMoney: 0 }))).toEqual([]);
  });
});
