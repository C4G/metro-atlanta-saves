import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { CreateCheckpointDto } from './dto/create-checkpoint.dto';
import { PrismaService } from '@mas/backend-prisma';
import { MailService } from '@mas/backend-mail';
import { SaveMonthlyProgressDto } from './dto/save-monthly-progress.dto';

const CONFIRMER = { select: { firstName: true, lastName: true } } as const;

@Injectable()
export class CheckpointsService {
  private readonly logger = new Logger(CheckpointsService.name);
  constructor(
    private prismaService: PrismaService,
    private mailService: MailService,
  ) {}

  async getParticipantProgress(userId: string, programId: string) {
    const enrollment = await this.prismaService.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: {
        program: { select: { checkpointNames: { orderBy: [{ sequence: 'asc' }, { name: 'asc' }] } } },
      },
    });
    if (!enrollment) throw new ForbiddenException('You can only view progress for programs you are enrolled in.');
    const checkpoints = await this.prismaService.checkpoint.findMany({
      where: { userId, programId },
      include: { images: true },
      orderBy: { updatedAt: 'desc' },
    });
    return { checkpointNames: enrollment.program.checkpointNames, checkpoints };
  }

  ensureParticipantReceiptMonth(userId: string, programId: string, name: string) {
    return this.saveParticipantProgress(userId, programId, name, null);
  }

  async saveParticipantProgress(userId: string, programId: string, name: string, body: SaveMonthlyProgressDto | null) {
    // Serializable retries prevent simultaneous first submissions from creating duplicate monthly entries.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prismaService.$transaction(
          async (tx) => {
            const enrollment = await tx.usersOnPrograms.findUnique({
              where: { userId_programId: { userId, programId } },
              select: { program: { select: { checkpointNames: { where: { name } } } } },
            });
            if (!enrollment) throw new ForbiddenException('You can only save progress for your own programs.');
            const configured = enrollment.program.checkpointNames[0];
            if (!configured || (configured.type !== 'Savings' && !/^month\s+\d+$/i.test(configured.name.trim()))) {
              throw new BadRequestException('This month is not available in your program.');
            }
            const entries = await tx.checkpoint.findMany({
              where: { userId, programId, name },
              include: { images: true },
              orderBy: { updatedAt: 'desc' },
            });
            if (body && entries.some((entry) => entry.images.some((image) => image.imageVerified))) {
              throw new ForbiddenException(
                'This progress has been verified. Contact your program team to make changes.',
              );
            }
            const existing = entries[0];
            const data = body
              ? {
                  application: body.application?.trim() || null,
                }
              : {};
            if (existing) {
              if (!body) return existing;
              return tx.checkpoint.update({ where: { id: existing.id }, data, include: { images: true } });
            }
            return tx.checkpoint.create({ data: { ...data, name, programId, userId }, include: { images: true } });
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (error instanceof HttpException) throw error;
        if (
          attempt === 2 ||
          typeof error !== 'object' ||
          error === null ||
          !('code' in error) ||
          error.code !== 'P2034'
        )
          throw new InternalServerErrorException('We could not save your progress. Please try again.');
      }
    }
    throw new BadRequestException('We could not save your progress. Please try again.');
  }

  async create(checkpoint: CreateCheckpointDto, staffId: string) {
    try {
      const createdCheckpoint = await this.prismaService.checkpoint.create({
        data: { ...checkpoint, ...this.confirmedBy(checkpoint.savedMoney, staffId) },
      });
      return createdCheckpoint;
    } catch (error: any) {
      throw new BadRequestException([error?.message || 'Failed to add checkpoint']);
    }
  }

  async findAll() {
    return await this.prismaService.checkpoint.findMany();
  }

  async findAllForUserAndProgram(programId: string, userId: string) {
    return await this.prismaService.checkpoint.findMany({
      where: { programId, userId },
      include: { images: true },
      orderBy: { checkpointName: { sequence: 'asc' } },
    });
  }

  async findOne(id: string) {
    return await this.prismaService.checkpoint.findUnique({
      where: { id },
    });
  }

  async findByUserAndCheckpointId(id: string, userId: string) {
    return await this.prismaService.checkpoint.findFirst({
      where: { id, userId },
    });
  }

  async getTotalAmountSaved(programId: string, userId: string[]) {
    const checkpointSavings = await this.prismaService.checkpoint.findMany({
      select: { userId: true, savedMoney: true },
      where: { programId, userId: { in: userId }, checkpointName: { type: 'Savings' } },
      orderBy: { createdAt: 'asc' },
    });
    return checkpointSavings.reduce<Record<string, number>>((prev, curr) => {
      if (prev[curr.userId]) {
        return { ...prev, [curr.userId]: prev[curr.userId] + (curr.savedMoney ?? 0) };
      }
      return { ...prev, [curr.userId]: curr.savedMoney ?? 0 };
    }, {});
  }

  async update(id: string, body: Partial<CreateCheckpointDto>, staffId: string) {
    return await this.prismaService.checkpoint.update({
      where: { id },
      data: { ...body, ...this.confirmedBy(body.savedMoney, staffId), updatedAt: new Date() },
    });
  }

  async remove(id: string) {
    try {
      const checkpoint = await this.prismaService.checkpoint.findUnique({
        where: { id },
      });

      if (!checkpoint) {
        throw new BadRequestException(['The checkpoint does not exist']);
      }

      return await this.prismaService.checkpoint.delete({
        where: { id },
      });
    } catch (error: any) {
      throw new BadRequestException([error?.message || 'Failed to delete checkpoint']);
    }
  }

  async approve(id: string, savedMoney: number, staffId: string, creditScore?: number | null) {
    const [, checkpoint] = await this.prismaService.$transaction([
      this.prismaService.image.updateMany({ where: { checkpointId: id }, data: { imageVerified: true } }),
      this.prismaService.checkpoint.update({
        where: { id },
        data: {
          savedMoney,
          ...(creditScore !== undefined && { creditScore }),
          savingsConfirmedAt: new Date(),
          savingsConfirmedById: staffId,
          savingsRejectedAt: null,
          updatedAt: new Date(),
        },
        include: { images: true, user: { select: { email: true } }, savingsConfirmedBy: CONFIRMER },
      }),
    ]);
    const { user, ...saved } = checkpoint;
    try {
      await this.mailService.sendCheckpointImageChanged(true, user.email, checkpoint.name);
    } catch (error) {
      this.logger.error('Receipt review saved, but approval email could not be sent.', error);
    }
    return saved;
  }

  async reject(id: string) {
    const [, checkpoint] = await this.prismaService.$transaction([
      this.prismaService.image.updateMany({ where: { checkpointId: id }, data: { imageVerified: false } }),
      this.prismaService.checkpoint.update({
        where: { id },
        data: {
          savedMoney: null,
          savingsConfirmedAt: null,
          savingsConfirmedById: null,
          savingsRejectedAt: new Date(),
          updatedAt: new Date(),
        },
        include: { images: true, user: { select: { email: true } }, savingsConfirmedBy: CONFIRMER },
      }),
    ]);
    const { user, ...saved } = checkpoint;
    try {
      await this.mailService.sendCheckpointImageChanged(false, user.email, checkpoint.name);
    } catch (error) {
      this.logger.error('Receipt review saved, but update email could not be sent.', error);
    }
    return saved;
  }

  async updateSavings(id: string, savedMoney: number, staffId: string, creditScore?: number | null) {
    return this.prismaService.checkpoint.update({
      where: { id },
      data: {
        savedMoney,
        ...(creditScore !== undefined && { creditScore }),
        savingsConfirmedAt: new Date(),
        savingsConfirmedById: staffId,
        updatedAt: new Date(),
      },
      include: { images: true, savingsConfirmedBy: CONFIRMER },
    });
  }

  confirmedBy(savedMoney: number | null | undefined, staffId: string) {
    if (savedMoney === undefined) return {};
    return savedMoney === null
      ? { savingsConfirmedAt: null, savingsConfirmedById: null }
      : { savingsConfirmedAt: new Date(), savingsConfirmedById: staffId };
  }
}
