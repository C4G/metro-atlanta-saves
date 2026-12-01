import { MailService } from '@mas/backend-mail';
import { PrismaService } from '@mas/backend-prisma';
import { imageAbsPath, imageRelPath } from '@mas/backend-shared';
import {
  kindForFile,
  kindForLink,
  MATERIAL_FILE_TYPES,
  MATERIAL_VIDEO_TYPES,
  MAX_MATERIAL_FILE_BYTES,
  ProgramMaterialView,
} from '@mas/models';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@mas/prisma-client';
import { stat, unlink } from 'node:fs/promises';
import { SaveMaterialDto } from './dto/save-material.dto';

const MATERIAL_SELECT = {
  id: true,
  programId: true,
  title: true,
  description: true,
  kind: true,
  month: true,
  sessionId: true,
  url: true,
  fileName: true,
  fileType: true,
  fileSize: true,
  createdAt: true,
} as const;

type MaterialRow = Prisma.ProgramMaterialGetPayload<{ select: typeof MATERIAL_SELECT }>;

export type MaterialViewer = { userId: string; isAdmin: boolean; isStaff: boolean };

const toMaterialView = (
  row: MaterialRow,
  extras: { viewed?: boolean; openedCount?: number | null } = {},
): ProgramMaterialView => ({
  ...row,
  isShared: row.programId === null,
  createdAt: row.createdAt.toISOString(),
  viewed: extras.viewed ?? false,
  openedCount: extras.openedCount ?? null,
});

export const checkMaterialFile = (file: Express.Multer.File) => {
  if (!MATERIAL_FILE_TYPES.includes(file.mimetype)) {
    void unlink(file.path).catch(() => undefined);
    throw new UnprocessableEntityException(['Upload a video, PDF, PowerPoint, Word document or image.']);
  }
  if (!MATERIAL_VIDEO_TYPES.includes(file.mimetype) && file.size > MAX_MATERIAL_FILE_BYTES) {
    void unlink(file.path).catch(() => undefined);
    throw new UnprocessableEntityException(['Files other than videos can be up to 50 MB.']);
  }
  return file;
};

export const parseRange = (header: string | undefined, size: number) => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || size === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
};

@Injectable()
export class ProgramMaterialsService {
  private readonly logger = new Logger(ProgramMaterialsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async list(programId: string, viewer: MaterialViewer) {
    const materials = await this.prisma.programMaterial.findMany({
      where: { OR: [{ programId }, { programId: null }] },
      select: MATERIAL_SELECT,
      orderBy: [{ month: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
    });
    const ids = materials.map(({ id }) => id);
    if (viewer.isStaff) {
      const views = await this.prisma.materialView.groupBy({
        by: ['materialId'],
        where: { materialId: { in: ids }, user: { UsersOnPrograms: { some: { programId } } } },
        _count: { _all: true },
      });
      const counts = new Map(views.map(({ materialId, _count }) => [materialId, _count._all]));
      return materials.map((row) => toMaterialView(row, { openedCount: counts.get(row.id) ?? 0 }));
    }
    const mine = await this.prisma.materialView.findMany({
      where: { userId: viewer.userId, materialId: { in: ids } },
      select: { materialId: true },
    });
    const seen = new Set(mine.map(({ materialId }) => materialId));
    return materials.map((row) => toMaterialView(row, { viewed: seen.has(row.id) }));
  }

  async create(programId: string, viewer: MaterialViewer, body: SaveMaterialDto, file?: Express.Multer.File) {
    if (!file && !body.url) throw new BadRequestException(['Upload a file or add a link.']);
    if (body.everyProgram && !viewer.isAdmin) {
      throw new ForbiddenException(['Only admins can add materials to every program.']);
    }
    if (body.sessionId) await this.assertSession(programId, body.sessionId);
    const shared = !!body.everyProgram;
    const material = await this.prisma.programMaterial.create({
      data: {
        programId: shared ? null : programId,
        title: body.title,
        description: body.description ?? null,
        kind: body.kind ?? (file ? kindForFile(file.mimetype) : kindForLink(body.url ?? '')),
        month: shared ? null : (body.month ?? null),
        sessionId: shared ? null : (body.sessionId ?? null),
        url: file ? null : (body.url ?? null),
        fileName: file?.originalname ?? null,
        fileType: file?.mimetype ?? null,
        fileSize: file?.size ?? null,
        filePath: file ? imageRelPath(file.path) : null,
        createdById: viewer.userId,
      },
      select: MATERIAL_SELECT,
    });
    if (body.notify && !shared) await this.notify(programId, material.title);
    return toMaterialView(material, { openedCount: 0 });
  }

  async update(programId: string, materialId: string, viewer: MaterialViewer, body: SaveMaterialDto) {
    const current = await this.find(programId, materialId, viewer, true);
    if (body.sessionId) await this.assertSession(programId, body.sessionId);
    const material = await this.prisma.programMaterial.update({
      where: { id: materialId },
      data: {
        title: body.title,
        description: body.description ?? null,
        ...(body.kind && { kind: body.kind }),
        ...(current.programId && { month: body.month ?? null, sessionId: body.sessionId ?? null }),
        ...(!current.filePath && body.url && { url: body.url }),
      },
      select: MATERIAL_SELECT,
    });
    return toMaterialView(material);
  }

  async remove(programId: string, materialId: string, viewer: MaterialViewer) {
    const material = await this.find(programId, materialId, viewer, true);
    await this.prisma.programMaterial.delete({ where: { id: materialId } });
    if (material.filePath) await unlink(imageAbsPath(material.filePath)).catch(() => undefined);
  }

  async file(programId: string, materialId: string, viewer: MaterialViewer) {
    const material = await this.find(programId, materialId, viewer, false);
    if (!material.filePath) throw new NotFoundException(['This material is a link, not a file.']);
    const path = imageAbsPath(material.filePath);
    const { size } = await stat(path).catch(() => {
      throw new NotFoundException(['This file is missing. Ask your program team to upload it again.']);
    });
    if (!viewer.isStaff) await this.markViewed(materialId, viewer.userId);
    return { path, size, type: material.fileType ?? 'application/octet-stream', name: material.fileName ?? 'material' };
  }

  async markViewed(materialId: string, userId: string) {
    await this.prisma.materialView.upsert({
      where: { materialId_userId: { materialId, userId } },
      create: { materialId, userId },
      update: {},
    });
  }

  async view(programId: string, materialId: string, viewer: MaterialViewer) {
    await this.find(programId, materialId, viewer, false);
    if (!viewer.isStaff) await this.markViewed(materialId, viewer.userId);
  }

  private async find(programId: string, materialId: string, viewer: MaterialViewer, editing: boolean) {
    const material = await this.prisma.programMaterial.findFirst({
      where: { id: materialId, OR: [{ programId }, { programId: null }] },
      select: { id: true, programId: true, filePath: true, fileType: true, fileName: true },
    });
    if (!material) throw new NotFoundException(['This material no longer exists.']);
    if (editing && material.programId === null && !viewer.isAdmin) {
      throw new ForbiddenException(['Only admins can change materials shown in every program.']);
    }
    return material;
  }

  private async assertSession(programId: string, sessionId: string) {
    const session = await this.prisma.programSession.findFirst({
      where: { id: sessionId, programId },
      select: { id: true },
    });
    if (!session) throw new BadRequestException(['That session is not part of this program.']);
  }

  private async notify(programId: string, title: string) {
    const program = await this.prisma.program.findUnique({
      where: { id: programId },
      select: {
        name: true,
        UsersOnPrograms: { where: { inactive: false }, select: { user: { select: { email: true, firstName: true } } } },
      },
    });
    for (const { user } of program?.UsersOnPrograms ?? []) {
      try {
        await this.mail.sendMaterialAdded({
          email: user.email,
          firstName: user.firstName,
          programName: program?.name ?? '',
          title,
          programId,
        });
      } catch (error) {
        this.logger.warn(`Material email to ${user.email} failed: ${String(error)}`);
      }
    }
  }
}
