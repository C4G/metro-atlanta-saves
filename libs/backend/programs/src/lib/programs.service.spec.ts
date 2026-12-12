jest.mock('@mas/backend-shared', () => ({ imageAbsPath: (path: string) => `/uploads/${path}` }));

import { PrismaService } from '@mas/backend-prisma';
import { unlink } from 'node:fs/promises';
import { Test } from '@nestjs/testing';

import { ProgramsService } from './programs.service';

jest.mock('node:fs/promises', () => ({ unlink: jest.fn(() => Promise.resolve()) }));

describe('ProgramsService', () => {
  const findMany = jest.fn();
  const findUnique = jest.fn();
  const findImages = jest.fn();
  const deleteImages = jest.fn();
  const deleteCheckpoints = jest.fn();
  const deleteProgram = jest.fn();
  let service: ProgramsService;

  beforeEach(async () => {
    findMany.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        ProgramsService,
        {
          provide: PrismaService,
          useValue: {
            program: { findMany, findUnique, delete: deleteProgram },
            image: { findMany: findImages, deleteMany: deleteImages },
            checkpoint: { deleteMany: deleteCheckpoints },
            $transaction: (operations: unknown[]) => Promise.all(operations),
          },
        },
      ],
    }).compile();

    service = module.get(ProgramsService);
  });

  it('searches program names and descriptions case-insensitively', async () => {
    findMany.mockResolvedValue([]);

    await service.findAllForPartner('partner-1', ' savings ');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          partnerId: 'partner-1',
          isTemplate: false,
          OR: [
            { name: { contains: 'savings', mode: 'insensitive' } },
            { description: { contains: 'savings', mode: 'insensitive' } },
          ],
        },
      }),
    );
  });

  it('does not add search conditions for an empty term', async () => {
    findMany.mockResolvedValue([]);

    await service.findAll('   ');

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { isTemplate: false } }));
  });

  it('deletes receipt files left by removed participants when the program is deleted', async () => {
    findUnique.mockResolvedValue({ Requirement: [], UsersOnPrograms: [] });
    findImages.mockResolvedValue([{ path: 'receipt-1.png' }]);
    deleteProgram.mockResolvedValue({ id: 'program-1' });

    await service.remove('program-1');

    expect(deleteImages).toHaveBeenCalledWith({ where: { checkpoint: { programId: 'program-1' } } });
    expect(unlink).toHaveBeenCalledWith(expect.stringContaining('receipt-1.png'));
  });
});
