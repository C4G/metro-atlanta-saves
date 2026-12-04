import { PrismaService } from '@mas/backend-prisma';
import {
  DEFAULT_SESSION_TIME_ZONE,
  ISO_DATE_PATTERN,
  monthDatesFor,
  monthDatesProblem,
  ProgramTemplateView,
  resolveSetup,
  savedMonthDates,
  TemplateSession,
  templateSessionsFrom,
  TemplateTask,
  templateTasksFrom,
  zonedDateInput,
  zonedTimeInput,
} from '@mas/models';
import { Prisma } from '@mas/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SaveTemplateDto, TemplateFromProgramDto } from './dto/program-setup.dto';
import { dayOfMonthFor, programMonthDates, programMonths } from './program-dates';

const TEMPLATE_INCLUDE = {
  updatedBy: { select: { firstName: true, lastName: true } },
  _count: { select: { programs: true } },
} as const;

type TemplateRow = Prisma.ProgramTemplateGetPayload<{ include: typeof TEMPLATE_INCLUDE }>;

const toTemplateView = (row: TemplateRow): ProgramTemplateView => ({
  id: row.id,
  name: row.name,
  description: row.description,
  months: row.months,
  startDate: row.startDate && ISO_DATE_PATTERN.test(row.startDate) ? row.startDate : null,
  monthDates: savedMonthDates(row.monthDates).length ? savedMonthDates(row.monthDates) : null,
  setup: resolveSetup(row.setup),
  workshops: row.workshops,
  tasks: templateTasksFrom(row.tasks),
  sessions: templateSessionsFrom(row.sessions),
  usedBy: row._count.programs,
  updatedAt: row.updatedAt.toISOString(),
  updatedBy: row.updatedBy ? `${row.updatedBy.firstName} ${row.updatedBy.lastName}`.trim() : null,
});

@Injectable()
export class ProgramTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.programTemplate.findMany({
      include: TEMPLATE_INCLUDE,
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(toTemplateView);
  }

  async get(id: string) {
    const row = await this.prisma.programTemplate.findUnique({ where: { id }, include: TEMPLATE_INCLUDE });
    if (!row) throw new NotFoundException(['This template no longer exists.']);
    return toTemplateView(row);
  }

  async create(body: SaveTemplateDto, userId: string) {
    const row = await this.prisma.programTemplate.create({
      data: { ...this.data(body), updatedById: userId },
      include: TEMPLATE_INCLUDE,
    });
    return toTemplateView(row);
  }

  async update(id: string, body: SaveTemplateDto, userId: string) {
    await this.get(id);
    const row = await this.prisma.programTemplate.update({
      where: { id },
      data: { ...this.data(body), updatedById: userId },
      include: TEMPLATE_INCLUDE,
    });
    return toTemplateView(row);
  }

  async duplicate(id: string, userId: string) {
    const template = await this.get(id);
    return this.create({ ...template, name: `${template.name} (copy)` }, userId);
  }

  async remove(id: string) {
    await this.get(id);
    await this.prisma.programTemplate.delete({ where: { id } });
  }

  async fromProgram(programId: string, body: TemplateFromProgramDto, userId: string) {
    const program = await this.prisma.program.findUnique({
      where: { id: programId },
      select: {
        setup: true,
        workshops: true,
        startDate: true,
        monthDates: true,
        checkpointNames: { select: { name: true } },
        Requirement: {
          where: { month: { not: null } },
          select: {
            name: true,
            month: true,
            dueAt: true,
            reminderDaysBefore: true,
            requiresReview: true,
            educationalContentId: true,
          },
        },
        sessions: {
          select: {
            name: true,
            month: true,
            startsAt: true,
            endsAt: true,
            timeZone: true,
            place: true,
            link: true,
            reminderDaysBefore: true,
          },
          orderBy: { startsAt: 'asc' },
        },
      },
    });
    if (!program) throw new NotFoundException(['This program no longer exists.']);
    const months = Math.max(programMonths(program.checkpointNames), 1);
    const dates = programMonthDates(program, months);
    const start = dates.length ? dates : null;
    const tasks: TemplateTask[] = program.Requirement.map((task) => {
      const month = task.month ?? 1;
      const dueDay =
        start && task.dueAt ? dayOfMonthFor(start, month, zonedDateInput(task.dueAt, DEFAULT_SESSION_TIME_ZONE)) : null;
      return {
        month,
        name: task.name,
        dueDay,
        reminderDaysBefore: dueDay ? task.reminderDaysBefore : null,
        requiresReview: task.requiresReview,
        educationalContentId: task.educationalContentId,
      };
    });
    const sessions: TemplateSession[] = program.sessions.map((session) => ({
      month: session.month,
      name: session.name,
      day: start ? dayOfMonthFor(start, session.month, zonedDateInput(session.startsAt, session.timeZone)) : 1,
      startTime: zonedTimeInput(session.startsAt, session.timeZone),
      endTime: zonedTimeInput(session.endsAt, session.timeZone),
      timeZone: session.timeZone,
      place: session.place,
      link: session.link,
      reminderDaysBefore: session.reminderDaysBefore,
    }));
    return this.create(
      {
        name: body.name,
        description: body.description ?? null,
        months,
        startDate: dates[0]?.start ?? null,
        monthDates: savedMonthDates(program.monthDates).length ? dates : null,
        setup: resolveSetup(program.setup),
        workshops: program.workshops,
        tasks,
        sessions,
      },
      userId,
    );
  }

  private data(body: SaveTemplateDto) {
    const custom = body.monthDates?.length ? body.monthDates : null;
    const dates = monthDatesFor(custom ? custom[0].start : (body.startDate ?? null), body.months, custom);
    const problem = custom ? monthDatesProblem(dates) : null;
    if (problem) throw new BadRequestException([problem]);
    return {
      name: body.name.trim(),
      description: body.description?.trim() || null,
      months: body.months,
      startDate: dates[0]?.start ?? null,
      monthDates: custom ? dates : Prisma.DbNull,
      setup: resolveSetup(body.setup),
      workshops: body.workshops.map((workshop) => workshop.trim()).filter(Boolean),
      tasks: templateTasksFrom(body.tasks.filter((task) => task.month <= body.months)),
      sessions: templateSessionsFrom(body.sessions.filter((session) => session.month <= body.months)),
    };
  }
}
