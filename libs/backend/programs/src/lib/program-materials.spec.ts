jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));
jest.mock('node:fs/promises', () => ({ stat: jest.fn(), unlink: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@mas/backend-shared', () => ({
  imageAbsPath: (path: string) => `/uploads/${path}`,
  imageRelPath: (path: string) => path.replace('/uploads/', ''),
}));

import { BadRequestException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { kindForFile, kindForLink, videoEmbedUrl } from '@mas/models';
import { unlink } from 'node:fs/promises';
import { checkMaterialFile, parseRange, ProgramMaterialsService } from './program-materials.service';

const row = {
  id: 'material-1',
  programId: 'program-1',
  title: 'Credit and debt workshop',
  description: null,
  kind: 'slides',
  month: 4,
  sessionId: null,
  url: null,
  fileName: 'credit.pdf',
  fileType: 'application/pdf',
  fileSize: 2048,
  createdAt: new Date('2026-11-20T12:00:00Z'),
};

describe('material helpers', () => {
  it('reads the kind from the file type or the link', () => {
    expect(kindForFile('video/mp4')).toBe('video');
    expect(kindForFile('application/vnd.openxmlformats-officedocument.presentationml.presentation')).toBe('slides');
    expect(kindForFile('application/pdf')).toBe('document');
    expect(kindForLink('https://youtu.be/abc123')).toBe('video');
    expect(kindForLink('https://forms.google.com/x')).toBe('link');
  });

  it('turns YouTube and Vimeo links into embeds', () => {
    expect(videoEmbedUrl('https://www.youtube.com/watch?v=abc123')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123',
    );
    expect(videoEmbedUrl('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871');
    expect(videoEmbedUrl('https://example.com/video')).toBeNull();
    expect(videoEmbedUrl('not a url')).toBeNull();
  });

  it('reads byte ranges so videos can be scrubbed', () => {
    expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
    expect(parseRange('bytes=900-', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange('bytes=2000-', 1000)).toBeNull();
    expect(parseRange(undefined, 1000)).toBeNull();
  });

  it('refuses unknown types and large files that are not videos', () => {
    const file = (mimetype: string, size: number) => ({ mimetype, size, path: '/tmp/x' }) as Express.Multer.File;
    expect(() => checkMaterialFile(file('text/plain', 10))).toThrow(UnprocessableEntityException);
    expect(() => checkMaterialFile(file('application/pdf', 60 * 1024 * 1024))).toThrow(UnprocessableEntityException);
    expect(checkMaterialFile(file('video/mp4', 400 * 1024 * 1024)).size).toBe(400 * 1024 * 1024);
  });
});

describe('ProgramMaterialsService', () => {
  const prisma = {
    programMaterial: {
      findMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    materialView: { groupBy: jest.fn(), findMany: jest.fn(), upsert: jest.fn() },
    programSession: { findFirst: jest.fn() },
    program: { findUnique: jest.fn() },
  };
  const mail = { sendMaterialAdded: jest.fn() };
  const staff = { userId: 'staff-1', isAdmin: false, isStaff: true };
  const admin = { userId: 'admin-1', isAdmin: true, isStaff: true };
  const participant = { userId: 'person-1', isAdmin: false, isStaff: false };
  const service = new ProgramMaterialsService(prisma as never, mail as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.programMaterial.create.mockImplementation(({ data }) =>
      Promise.resolve({ ...row, ...data, createdAt: row.createdAt }),
    );
  });

  it('shows staff how many participants opened each material, and participants what they have seen', async () => {
    prisma.programMaterial.findMany.mockResolvedValue([row, { ...row, id: 'material-2', programId: null }]);
    prisma.materialView.groupBy.mockResolvedValue([{ materialId: 'material-1', _count: { _all: 7 } }]);
    const forStaff = await service.list('program-1', staff);
    expect(forStaff.map(({ openedCount, isShared }) => [openedCount, isShared])).toEqual([
      [7, false],
      [0, true],
    ]);
    prisma.materialView.findMany.mockResolvedValue([{ materialId: 'material-2' }]);
    const forParticipant = await service.list('program-1', participant);
    expect(forParticipant.map(({ viewed }) => viewed)).toEqual([false, true]);
  });

  it('adds a link, works out its kind and emails participants when asked', async () => {
    prisma.program.findUnique.mockResolvedValue({
      name: 'Pilot',
      UsersOnPrograms: [{ user: { email: 'maya@example.com', firstName: 'Maya' } }],
    });
    await service.create('program-1', staff, {
      title: 'Budget video',
      url: 'https://youtu.be/abc123',
      notify: true,
      month: 2,
    });
    expect(prisma.programMaterial.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        programId: 'program-1',
        kind: 'video',
        url: 'https://youtu.be/abc123',
        month: 2,
        filePath: null,
      }),
    );
    expect(mail.sendMaterialAdded).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'maya@example.com', title: 'Budget video' }),
    );
  });

  it('stores uploaded files and lets only admins share with every program', async () => {
    const file = {
      originalname: 'credit.pdf',
      mimetype: 'application/pdf',
      size: 2048,
      path: '/uploads/images/materials/a.pdf',
    };
    await expect(
      service.create('program-1', staff, {
        title: 'How to upload a receipt',
        url: 'https://youtu.be/x',
        everyProgram: true,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await service.create(
      'program-1',
      admin,
      { title: 'Guide', everyProgram: true, month: 3 },
      file as Express.Multer.File,
    );
    expect(prisma.programMaterial.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        programId: null,
        month: null,
        kind: 'document',
        fileName: 'credit.pdf',
        fileSize: 2048,
      }),
    );
    await expect(service.create('program-1', staff, { title: 'Nothing' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('only lets admins change shared materials, and removes the stored file', async () => {
    prisma.programMaterial.findFirst.mockResolvedValue({
      id: 'material-2',
      programId: null,
      filePath: 'images/materials/a.pdf',
    });
    await expect(service.remove('program-1', 'material-2', staff)).rejects.toBeInstanceOf(ForbiddenException);
    await service.remove('program-1', 'material-2', admin);
    expect(prisma.programMaterial.delete).toHaveBeenCalledWith({ where: { id: 'material-2' } });
    expect(unlink).toHaveBeenCalled();
  });

  it('refuses sessions from another program', async () => {
    prisma.programSession.findFirst.mockResolvedValue(null);
    await expect(
      service.create('program-1', staff, {
        title: 'Slides',
        url: 'https://example.com/slides',
        sessionId: 'session-9',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('records a participant view, but not a staff one', async () => {
    prisma.programMaterial.findFirst.mockResolvedValue({ id: 'material-1', programId: 'program-1', filePath: null });
    await service.view('program-1', 'material-1', staff);
    expect(prisma.materialView.upsert).not.toHaveBeenCalled();
    await service.view('program-1', 'material-1', participant);
    expect(prisma.materialView.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { materialId: 'material-1', userId: 'person-1' } }),
    );
  });
});
