import { MailService } from '@mas/backend-mail';
import { PrismaService } from '@mas/backend-prisma';
import { ProgramSessionView, UserFull, zonedTimeToUtc } from '@mas/models';
import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SaveProgramSessionDto } from './dto/save-program-session.dto';

const DAY = 24 * 60 * 60 * 1000;

const SESSION_SELECT = {
  id: true,
  programId: true,
  month: true,
  name: true,
  startsAt: true,
  endsAt: true,
  timeZone: true,
  place: true,
  link: true,
  reminderDaysBefore: true,
} as const;

type SessionRow = {
  id: string;
  programId: string;
  month: number;
  name: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  place: string | null;
  link: string | null;
  reminderDaysBefore: number | null;
};

const toSessionView = (row: SessionRow): ProgramSessionView => ({
  ...row,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
});

export const sessionTimes = (body: SaveProgramSessionDto) => {
  const startsAt = zonedTimeToUtc(body.date, body.startTime, body.timeZone);
  const endsAt = zonedTimeToUtc(body.date, body.endTime, body.timeZone);
  if (endsAt <= startsAt) {
    throw new BadRequestException(['The session has to end after it starts.']);
  }
  return { startsAt, endsAt };
};

const trimmed = (value: string | null | undefined) => value?.trim() || null;

@Injectable()
export class ProgramSessionsService {
  private readonly logger = new Logger(ProgramSessionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async list(programId: string) {
    const sessions = await this.prisma.programSession.findMany({
      where: { programId },
      select: SESSION_SELECT,
      orderBy: { startsAt: 'asc' },
    });
    return sessions.map(toSessionView);
  }

  async listForParticipant(programId: string, userId: string) {
    const enrolled = await this.prisma.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: { userId: true },
    });
    if (!enrolled) throw new UnauthorizedException(['You are not enrolled in this program.']);
    return this.list(programId);
  }

  async create(programId: string, body: SaveProgramSessionDto) {
    const session = await this.prisma.programSession.create({
      data: {
        programId,
        month: body.month,
        name: body.name.trim(),
        ...sessionTimes(body),
        timeZone: body.timeZone,
        place: trimmed(body.place),
        link: trimmed(body.link),
        reminderDaysBefore: body.reminderDaysBefore ?? null,
      },
      select: SESSION_SELECT,
    });
    return toSessionView(session);
  }

  async update(programId: string, sessionId: string, body: SaveProgramSessionDto) {
    await this.find(programId, sessionId);
    const session = await this.prisma.programSession.update({
      where: { id: sessionId },
      data: {
        month: body.month,
        name: body.name.trim(),
        ...sessionTimes(body),
        timeZone: body.timeZone,
        place: trimmed(body.place),
        link: trimmed(body.link),
        reminderDaysBefore: body.reminderDaysBefore ?? null,
        reminderSentAt: null,
      },
      select: SESSION_SELECT,
    });
    return toSessionView(session);
  }

  async remove(programId: string, sessionId: string) {
    await this.find(programId, sessionId);
    await this.prisma.programSession.delete({ where: { id: sessionId } });
  }

  async calendar(user: Pick<UserFull, 'id' | 'role' | 'partnerId'>) {
    const enrollments = await this.prisma.usersOnPrograms.findMany({
      where: { userId: user.id },
      select: { programId: true },
    });
    const enrolledIds = enrollments.map(({ programId }) => programId);
    const managedScope =
      user.role === 'Administrator'
        ? {}
        : user.role === 'Partner_Staff' && user.partnerId
          ? { partnerId: user.partnerId }
          : null;
    const sessions = await this.prisma.programSession.findMany({
      where: {
        OR: [
          { programId: { in: enrolledIds } },
          ...(managedScope ? [{ program: { ...managedScope, isTemplate: false } }] : []),
        ],
      },
      select: { ...SESSION_SELECT, program: { select: { name: true } } },
      orderBy: { startsAt: 'asc' },
    });
    const enrolled = new Set(enrolledIds);
    return sessions.map(({ program, ...session }) => ({
      ...toSessionView(session),
      programName: program.name,
      isEnrolled: enrolled.has(session.programId),
    }));
  }

  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'session-reminder-dispatch', waitForCompletion: true })
  async sendDueReminders(now = new Date()) {
    const due = await this.prisma.programSession.findMany({
      where: {
        reminderDaysBefore: { not: null },
        reminderSentAt: null,
        startsAt: { gt: now, lte: new Date(now.getTime() + 7 * DAY) },
        program: { inactiveAt: null },
      },
      select: {
        ...SESSION_SELECT,
        program: {
          select: {
            name: true,
            UsersOnPrograms: {
              where: { inactive: false },
              select: { user: { select: { email: true, firstName: true } } },
            },
          },
        },
      },
    });
    for (const session of due) {
      if (session.startsAt.getTime() - (session.reminderDaysBefore ?? 0) * DAY > now.getTime()) continue;
      const claimed = await this.prisma.programSession.updateMany({
        where: { id: session.id, reminderSentAt: null },
        data: { reminderSentAt: now },
      });
      if (!claimed.count) continue;
      for (const { user } of session.program.UsersOnPrograms) {
        try {
          await this.mail.sendSessionReminder({
            email: user.email,
            firstName: user.firstName,
            programName: session.program.name,
            session: toSessionView(session),
          });
        } catch (error) {
          this.logger.warn(`Session reminder ${session.id} to ${user.email} failed: ${String(error)}`);
        }
      }
    }
  }

  private async find(programId: string, sessionId: string) {
    const session = await this.prisma.programSession.findFirst({
      where: { id: sessionId, programId },
      select: { id: true },
    });
    if (!session) throw new NotFoundException(['This session no longer exists.']);
    return session;
  }
}
