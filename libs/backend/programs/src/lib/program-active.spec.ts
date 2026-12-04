import { BadRequestException, UnauthorizedException } from '@nestjs/common';

jest.mock('@mas/backend-prisma', () => ({ PrismaService: class {} }));
jest.mock('@mas/backend-shared', () => ({
  ...jest.requireActual('../../../shared/src/lib/util/validate-user-any-role'),
  ...jest.requireActual('../../../shared/src/lib/util/validate-user-is-admin-or-staff'),
  ...jest.requireActual('../../../shared/src/lib/util/decorator/role.decorator'),
  ...jest.requireActual('../../../shared/src/lib/util/guard/role.guard'),
  ...jest.requireActual('../../../shared/src/lib/util/is-user-admin'),
  ManagedSessionGuard: class {},
  imageAbsPath: (path: string) => `/uploads/${path}`,
}));
import { ProgramsController } from './programs.controller';
import { ProgramsService } from './programs.service';

describe('Making a program inactive', () => {
  const setActive = jest.fn();
  const controller = new ProgramsController({
    getPartnerId: jest.fn().mockResolvedValue('partner-1'),
    setActive,
  } as never);
  const request = (role: string, partnerId = 'partner-1') => ({ user: { id: 'user-1', role, partnerId } }) as never;

  beforeEach(() => setActive.mockReset());

  it('lets partner staff change their own program', async () => {
    await controller.setActive(request('Partner_Staff'), 'program-1', { active: false });
    expect(setActive).toHaveBeenCalledWith('program-1', false);
  });

  it('stops partner staff from changing another partner’s program', async () => {
    await expect(
      controller.setActive(request('Partner_Staff', 'partner-2'), 'program-1', { active: false }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(setActive).not.toHaveBeenCalled();
  });

  it('lets administrators change any program', async () => {
    await controller.setActive(request('Administrator', 'partner-2'), 'program-1', { active: true });
    expect(setActive).toHaveBeenCalledWith('program-1', true);
  });
});

describe('ProgramsService inactive programs', () => {
  const prisma = {
    program: { update: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
    enrollment: { create: jest.fn() },
  };
  const service = new ProgramsService(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('stamps the time a program becomes inactive and clears it when made active again', async () => {
    await service.setActive('program-1', false);
    expect(prisma.program.update.mock.calls[0][0].data.inactiveAt).toBeInstanceOf(Date);
    await service.setActive('program-1', true);
    expect(prisma.program.update.mock.calls[1][0].data.inactiveAt).toBeNull();
  });

  it('turns away enrollments for an inactive program', async () => {
    prisma.program.findUnique.mockResolvedValue({ inactiveAt: new Date('2026-12-01T00:00:00Z') });
    await expect(service.enroll({ programId: 'program-1' } as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it('leaves inactive programs out of upcoming programs', async () => {
    prisma.program.findMany.mockResolvedValue([]);
    await service.findUpcoming();
    expect(prisma.program.findMany.mock.calls[0][0].where).toEqual(expect.objectContaining({ inactiveAt: null }));
  });
});
