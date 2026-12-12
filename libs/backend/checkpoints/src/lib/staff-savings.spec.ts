jest.mock('@mas/backend-prisma', () => ({ PrismaService: class {} }));
jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));
jest.mock('@thallesp/nestjs-better-auth', () => ({ AuthService: class AuthService {} }));
jest.mock('better-auth/node', () => ({ fromNodeHeaders: jest.fn() }));

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CheckpointsController } from './checkpoints.controller';

type Args = ConstructorParameters<typeof CheckpointsController>;
type StaffRequest = Parameters<CheckpointsController['approve']>[0];

describe('Staff-entered savings', () => {
  const service = {
    approve: jest.fn(),
    reject: jest.fn(),
    update: jest.fn(),
    updateSavings: jest.fn(),
    findOne: jest.fn(),
  };
  const prisma = { checkpoint: { findUnique: jest.fn() } };
  const controller = new CheckpointsController(
    service as unknown as Args[0],
    { findOne: async () => ({ partnerId: 'partner-1' }) } as unknown as Args[1],
    {} as Args[2],
    prisma as unknown as Args[3],
  );
  const request = (role: string, id = 'staff-1') => ({ user: { id, role, partnerId: 'partner-1' } }) as StaffRequest;

  beforeEach(() => jest.clearAllMocks());

  it('approves a statement with the amount and the staff member who entered it', async () => {
    prisma.checkpoint.findUnique.mockResolvedValue({ id: 'month-1', programId: 'program-1', images: [{ id: 'img' }] });
    await controller.approve(request('Partner_Staff'), 'month-1', { savedMoney: 180, creditScore: 640 });
    expect(service.approve).toHaveBeenCalledWith('month-1', 180, 'staff-1', 640);
  });

  it('needs a statement before approving', async () => {
    prisma.checkpoint.findUnique.mockResolvedValue({ id: 'month-1', programId: 'program-1', images: [] });
    await expect(controller.approve(request('Partner_Staff'), 'month-1', { savedMoney: 180 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(service.approve).not.toHaveBeenCalled();
  });

  it('only rejects months that are not approved yet', async () => {
    service.findOne.mockResolvedValue({ id: 'month-1', programId: 'program-1', savedMoney: 180 });
    await expect(controller.reject(request('Partner_Staff'), 'month-1')).rejects.toBeInstanceOf(BadRequestException);
    service.findOne.mockResolvedValue({ id: 'month-1', programId: 'program-1', savedMoney: null });
    await controller.reject(request('Partner_Staff'), 'month-1');
    expect(service.reject).toHaveBeenCalledWith('month-1');
  });

  it('lets staff enter an amount without an approved statement', async () => {
    service.findOne.mockResolvedValue({ id: 'month-1', programId: 'program-1', savedMoney: null });
    await controller.updateSavings(request('Administrator'), 'month-1', { savedMoney: 90 });
    expect(service.updateSavings).toHaveBeenCalledWith('month-1', 90, 'staff-1', undefined);
  });

  it('keeps entering amounts to staff of the same partner', async () => {
    service.findOne.mockResolvedValue({ id: 'month-1', programId: 'program-1', savedMoney: null });
    const outsider = { user: { id: 'staff-2', role: 'Partner_Staff', partnerId: 'partner-2' } } as StaffRequest;
    await expect(controller.updateSavings(outsider, 'month-1', { savedMoney: 90 })).rejects.toThrow();
    expect(service.updateSavings).not.toHaveBeenCalled();
  });

  it('stops participants from setting their own amount through other updates', async () => {
    await expect(
      controller.update(request('Participant', 'participant-1'), 'month-1', { savedMoney: 500 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.create(request('Participant', 'participant-1'), {
        name: 'Month 1',
        savedMoney: 500,
        userId: 'participant-1',
        programId: 'program-1',
      } as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.update).not.toHaveBeenCalled();
  });
});
