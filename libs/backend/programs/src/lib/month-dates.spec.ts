jest.mock('@mas/backend-shared', () => ({ imageAbsPath: (path: string) => `/uploads/${path}` }));

import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@mas/prisma-client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateProgramDto } from './dto/update-program.dto';
import { ProgramsService } from './programs.service';

describe('ProgramsService month dates', () => {
  const program = {
    id: 'program-1',
    startDate: new Date('2027-03-01T05:00:00.000Z'),
    endDate: new Date('2027-05-31T12:00:00.000Z'),
    monthDates: null as unknown,
    setup: null,
    checkpointNames: [{ name: 'Month 1' }, { name: 'Month 2' }, { name: 'Month 3' }],
  };
  const tx = {
    program: { update: jest.fn() },
    requirement: { findMany: jest.fn(), update: jest.fn() },
    programSession: { findMany: jest.fn(), update: jest.fn() },
  };
  const prisma = {
    program: { findUnique: jest.fn() },
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  let service: ProgramsService;

  beforeEach(() => {
    jest.clearAllMocks();
    program.monthDates = null;
    prisma.program.findUnique.mockResolvedValue(program);
    tx.requirement.findMany.mockResolvedValue([]);
    tx.programSession.findMany.mockResolvedValue([]);
    service = new ProgramsService(prisma as never);
  });

  const custom = [
    { start: '2027-03-01', end: '2027-03-31' },
    { start: '2027-04-15', end: '2027-05-14' },
    { start: '2027-05-15', end: '2027-06-14' },
  ];

  it('saves custom month dates, moves the end date and keeps a break between months', async () => {
    await service.update('program-1', { monthDates: custom });

    const data = tx.program.update.mock.calls[0][0].data;
    expect(data.monthDates).toEqual(custom);
    expect(data.endDate.toISOString()).toBe('2027-06-14T12:00:00.000Z');
    expect(data.startDate.toISOString()).toBe('2027-03-01T05:00:00.000Z');
  });

  it('moves tasks and sessions with their month and keeps their time of day', async () => {
    tx.requirement.findMany.mockResolvedValue([
      { id: 'task-1', month: 2, dueAt: new Date('2027-04-11T03:59:00.000Z') },
      { id: 'task-2', month: 1, dueAt: new Date('2027-03-11T04:59:00.000Z') },
    ]);
    tx.programSession.findMany.mockResolvedValue([
      {
        id: 'session-1',
        month: 3,
        startsAt: new Date('2027-05-20T22:00:00.000Z'),
        endsAt: new Date('2027-05-20T23:30:00.000Z'),
        timeZone: 'America/New_York',
      },
    ]);

    await service.update('program-1', { monthDates: custom });

    expect(tx.requirement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ month: { in: [2, 3] } }) }),
    );
    expect(tx.requirement.update).toHaveBeenCalledWith({
      where: { id: 'task-1' },
      data: { dueAt: new Date('2027-04-25T03:59:00.000Z'), updatedAt: expect.any(Date) },
    });
    expect(tx.programSession.update).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: { startsAt: new Date('2027-06-03T22:00:00.000Z'), endsAt: new Date('2027-06-03T23:30:00.000Z') },
    });
  });

  it('moves a task that was already outside its month without pulling it in', async () => {
    tx.requirement.findMany.mockResolvedValue([
      { id: 'task-1', month: 2, dueAt: new Date('2027-07-02T03:59:00.000Z') },
    ]);

    await service.update('program-1', { monthDates: custom });

    expect(tx.requirement.update).toHaveBeenCalledWith({
      where: { id: 'task-1' },
      data: { dueAt: new Date('2027-07-16T03:59:00.000Z'), updatedAt: expect.any(Date) },
    });
  });

  it('shifts saved month dates when the start date changes', async () => {
    program.monthDates = custom;

    await service.update('program-1', { startDate: new Date('2027-03-08T05:00:00.000Z') });

    expect(tx.program.update.mock.calls[0][0].data.monthDates[1]).toEqual({ start: '2027-04-22', end: '2027-05-21' });
  });

  it('goes back to automatic dates', async () => {
    program.monthDates = custom;

    await service.update('program-1', { monthDates: null });

    const data = tx.program.update.mock.calls[0][0].data;
    expect(data.monthDates).toBe(Prisma.DbNull);
    expect(data.endDate.toISOString()).toBe('2027-05-31T12:00:00.000Z');
  });

  it('refuses months that overlap', async () => {
    await expect(
      service.update('program-1', {
        monthDates: [
          { start: '2027-03-01', end: '2027-04-10' },
          { start: '2027-04-01', end: '2027-04-30' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.program.update).not.toHaveBeenCalled();
  });

  it('checks month date formats', async () => {
    const dto = plainToInstance(UpdateProgramDto, { monthDates: [{ start: 'March 1', end: '2027-03-31' }] });
    expect(await validate(dto)).toHaveLength(1);
  });
});
