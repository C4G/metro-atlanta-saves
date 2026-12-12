import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ParticipantTrackerService } from './participant-tracker.service';

describe('ParticipantTrackerService', () => {
  const prisma = {
    usersOnPrograms: { findUnique: jest.fn() },
    workshopAttendance: { findMany: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
    participantCheckin: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };
  const service = new ParticipantTrackerService(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usersOnPrograms.findUnique.mockResolvedValue({ program: { workshops: ['Orientation', 'Budgeting'] } });
    prisma.workshopAttendance.findMany.mockResolvedValue([
      { workshop: 'Orientation', attendedAt: new Date('2026-09-10T12:00:00Z') },
    ]);
    prisma.participantCheckin.findMany.mockResolvedValue([]);
  });

  it('lists the program’s workshops with what the participant attended', async () => {
    await expect(service.get('program-1', 'person-1')).resolves.toEqual({
      workshops: [
        { name: 'Orientation', attendedAt: '2026-09-10T12:00:00.000Z' },
        { name: 'Budgeting', attendedAt: null },
      ],
      checkins: [],
    });
  });

  it('ticks and unticks workshops, but only the program’s own', async () => {
    await service.setAttendance('program-1', 'person-1', { workshop: 'Budgeting', attended: true });
    expect(prisma.workshopAttendance.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { programId: 'program-1', userId: 'person-1', workshop: 'Budgeting' } }),
    );
    await service.setAttendance('program-1', 'person-1', { workshop: 'Orientation', attended: false });
    expect(prisma.workshopAttendance.deleteMany).toHaveBeenCalledWith({
      where: { programId: 'program-1', userId: 'person-1', workshop: 'Orientation' },
    });
    await expect(
      service.setAttendance('program-1', 'person-1', { workshop: 'Investing', attended: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('saves a check-in with the staff member who wrote it', async () => {
    prisma.participantCheckin.create.mockResolvedValue({
      id: 'checkin-1',
      month: 2,
      date: new Date('2026-10-15T12:00:00Z'),
      note: 'Set up a transfer',
      createdBy: { firstName: 'Dana', lastName: 'Brooks' },
    });
    const checkin = await service.addCheckin('program-1', 'person-1', 'staff-1', {
      month: 2,
      date: '2026-10-15T12:00:00.000Z',
      note: '  Set up a transfer ',
    });
    expect(prisma.participantCheckin.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ note: 'Set up a transfer', createdById: 'staff-1', month: 2 }),
    );
    expect(checkin).toEqual(expect.objectContaining({ createdBy: 'Dana Brooks', date: '2026-10-15T12:00:00.000Z' }));
  });

  it('refuses people outside the program and check-ins that are gone', async () => {
    prisma.usersOnPrograms.findUnique.mockResolvedValueOnce(null);
    await expect(service.get('program-1', 'person-9')).rejects.toBeInstanceOf(BadRequestException);
    prisma.participantCheckin.findFirst.mockResolvedValueOnce(null);
    await expect(service.removeCheckin('program-1', 'person-1', 'checkin-9')).rejects.toBeInstanceOf(NotFoundException);
  });
});
