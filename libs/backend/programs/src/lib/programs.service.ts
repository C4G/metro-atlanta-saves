import { PrismaService } from '@mas/backend-prisma';
import { imageAbsPath } from '@mas/backend-shared';
import {
  addDays,
  clampToMonth,
  daysBetween,
  DEFAULT_PROGRAM_MONTHS,
  DEFAULT_SESSION_TIME_ZONE,
  MonthDates,
  monthDatesFor,
  monthDatesProblem,
  resolveSetup,
  savedMonthDates,
  savingsGoalFor,
  shiftMonthDates,
  templateSessionsFrom,
  templateTasksFrom,
  zonedDateInput,
  zonedTimeInput,
  zonedTimeToUtc,
} from '@mas/models';
import { Prisma } from '@mas/prisma-client';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { CreateProgramDto } from './dto/create-program.dto';
import { ProgramSetupDto } from './dto/program-setup.dto';
import {
  dayInMonth,
  dueDateFor,
  programEndDate,
  programMonthDates,
  programMonths,
  programStartDate,
  startIsoOf,
} from './program-dates';
import { EnrollDto } from './dto/enroll.dto';
import { UpdateProgramDto } from './dto/update-program.dto';
import { SaveMonthlyPlanDto } from './dto/save-monthly-plan.dto';
import { SaveFrequentTaskDto } from './dto/save-frequent-task.dto';

const monthNumber = (name: string) => Number(/^month\s+(\d+)$/i.exec(name.trim())?.[1] ?? 0);

@Injectable()
export class ProgramsService {
  constructor(private prismaService: PrismaService) {}

  async getPartnerId(programId: string) {
    const program = await this.prismaService.program.findUnique({
      select: { partnerId: true },
      where: { id: programId },
    });
    if (!program) {
      throw new BadRequestException(['The program does not exist']);
    }
    return program.partnerId;
  }

  async approveEnrollment(enrollmentId: string) {
    const enrollment = await this.prismaService.enrollment.findUnique({
      where: { id: enrollmentId },
    });
    if (!enrollment) {
      throw new BadRequestException(['The enrollment does not exist']);
    }
    const { id, meetingAvailablility, employerCommitted, interest, gain, zipCode, address, ...allData } = enrollment;
    const enrollmentData = {
      ...allData,
      address: `${address}, ${zipCode}`,
    };
    const userOnProgram = await this.prismaService.usersOnPrograms.create({
      data: {
        ...enrollmentData,
      },
    });
    if (!userOnProgram) {
      throw new BadRequestException(['Failed to approve enrollment']);
    }
    const checkpointNames = await this.prismaService.checkpointName.findMany();
    const data = checkpointNames.map(({ name }) => ({
      userId: enrollmentData.userId,
      programId: enrollmentData.programId,
      name,
    }));
    await this.prismaService.checkpoint.createMany({
      data,
    });
    const deleted = await this.prismaService.enrollment.delete({
      where: { id: enrollmentId },
      include: { user: true },
    });

    const {
      user: { firstName, lastName },
      ...rest
    } = deleted;

    return {
      ...rest,
      firstName,
      lastName,
    };
  }

  async rejectEnrollment(enrollmentId: string) {
    const deleted = await this.prismaService.enrollment.delete({
      where: { id: enrollmentId },
      include: { user: true },
    });

    const {
      user: { firstName, lastName },
      ...rest
    } = deleted;

    return {
      ...rest,
      firstName,
      lastName,
    };
  }

  async create(partnerId: string, { setup, templateId, months, workshops, monthDates, ...program }: CreateProgramDto) {
    const template = templateId
      ? await this.prismaService.programTemplate.findUnique({ where: { id: templateId } })
      : null;
    if (templateId && !template) throw new BadRequestException(['This template no longer exists.']);
    const length = months ?? template?.months ?? DEFAULT_PROGRAM_MONTHS;
    const chosen = resolveSetup(setup ?? template?.setup);
    const custom = monthDates?.length ? monthDates : null;
    const requestedStart = program.startDate ? new Date(program.startDate) : null;
    const dates = monthDatesFor(startIsoOf(requestedStart), length, custom);
    const problem = custom ? monthDatesProblem(dates) : null;
    if (problem) throw new BadRequestException([problem]);
    const startDate = custom ? programStartDate(dates) : requestedStart;
    const created = await this.prismaService.program.create({
      data: {
        name: program.name,
        description: program.description,
        partnerId,
        startDate,
        ...(custom && { monthDates: dates }),
        endDate: program.endDate ? new Date(program.endDate) : programEndDate(dates),
        setup: chosen,
        workshops: workshops ?? template?.workshops ?? [],
        savingsGoal: savingsGoalFor(chosen, length),
        templateId: template?.id ?? null,
      },
    });
    await this.saveMonthlyPlan(created.id, { months: length, assignments: [] });
    if (template) await this.applyTemplatePlan(created.id, dates, template);
    return this.findOne(created.id);
  }

  async updateSetup(id: string, setup: ProgramSetupDto) {
    const program = await this.findOne(id);
    const chosen = resolveSetup(setup);
    return this.prismaService.program.update({
      where: { id },
      data: {
        setup: chosen,
        savingsGoal: savingsGoalFor(chosen, programMonths(program.checkpointNames)),
        updatedAt: new Date(),
      },
      include: { checkpointNames: { select: { name: true } }, partner: { select: { name: true } } },
    });
  }

  async programLength(id: string) {
    return programMonths((await this.findOne(id)).checkpointNames);
  }

  private async applyTemplatePlan(
    programId: string,
    dates: MonthDates[],
    template: { tasks: Prisma.JsonValue; sessions: Prisma.JsonValue },
  ) {
    const tasks = templateTasksFrom(template.tasks);
    const sessions = templateSessionsFrom(template.sessions);
    const start = dates.length ? dates : null;
    if (tasks.length) {
      await this.prismaService.requirement.createMany({
        data: tasks.map((task) => ({
          programId,
          name: task.name,
          month: task.month,
          dueAt: start && task.dueDay ? dueDateFor(start, task.month, task.dueDay) : null,
          reminderDaysBefore: start && task.dueDay ? task.reminderDaysBefore : null,
          requiresReview: task.requiresReview,
          educationalContentId: task.educationalContentId,
        })),
      });
    }
    if (start && sessions.length) {
      await this.prismaService.programSession.createMany({
        data: sessions.map((session) => {
          const date = dayInMonth(start, session.month, session.day);
          return {
            programId,
            month: session.month,
            name: session.name,
            startsAt: zonedTimeToUtc(date, session.startTime, session.timeZone),
            endsAt: zonedTimeToUtc(date, session.endTime, session.timeZone),
            timeZone: session.timeZone,
            place: session.place,
            link: session.link,
            reminderDaysBefore: session.reminderDaysBefore,
          };
        }),
      });
    }
  }

  async findAll(search?: string) {
    return await this.prismaService.program.findMany({
      where: { isTemplate: false, ...this.programSearchWhere(search) },
      include: {
        checkpointNames: {
          select: {
            name: true,
          },
        },
        partner: { select: { name: true } },
        template: { select: { name: true } },
      },
    });
  }

  async enroll(enrollData: EnrollDto) {
    const program = await this.prismaService.program.findUnique({
      where: { id: enrollData.programId },
      select: { inactiveAt: true },
    });
    if (program?.inactiveAt) throw new BadRequestException(['This program is no longer taking enrollments.']);
    try {
      return await this.prismaService.enrollment.create({
        data: enrollData,
      });
    } catch {
      throw new BadRequestException(["You're already enrolled in this program. Please wait to be accepted!"]);
    }
  }

  async setActive(id: string, active: boolean) {
    return this.prismaService.program.update({
      where: { id },
      data: { inactiveAt: active ? null : new Date(), updatedAt: new Date() },
      include: { checkpointNames: true },
    });
  }

  async findAllForPartner(partnerId: string, search?: string) {
    return await this.prismaService.program.findMany({
      where: {
        partnerId,
        isTemplate: false,
        ...this.programSearchWhere(search),
      },
      include: {
        checkpointNames: {
          select: {
            name: true,
          },
        },
        partner: { select: { name: true } },
        template: { select: { name: true } },
      },
    });
  }

  private programSearchWhere(search?: string) {
    const term = search?.trim();
    return term
      ? {
          OR: [
            { name: { contains: term, mode: 'insensitive' as const } },
            { description: { contains: term, mode: 'insensitive' as const } },
          ],
        }
      : {};
  }

  async findUpcoming(id?: string) {
    return await this.prismaService.program.findMany({
      select: { id: true, name: true, startDate: true, endDate: true, description: true, checkpointNames: true },
      where: {
        startDate: {
          gte: new Date(),
        },
        inactiveAt: null,
        isTemplate: false,
        id,
      },
    });
  }

  async getEnrollments(programId: string) {
    const enrollments = await this.prismaService.enrollment.findMany({
      where: { programId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });

    return enrollments.map(({ user, ...rest }) => ({
      ...rest,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    }));
  }

  async getProgramsForUser(userId: string) {
    return this.prismaService.program.findMany({
      where: {
        UsersOnPrograms: {
          some: {
            userId: userId,
          },
        },
      },
      include: {
        checkpointNames: {
          select: {
            name: true,
          },
        },
        partner: { select: { name: true } },
        template: { select: { name: true } },
      },
    });
  }

  async findOne(id: string) {
    const program = await this.prismaService.program.findUnique({
      where: { id },
      include: {
        checkpointNames: {
          select: {
            name: true,
          },
        },
        partner: { select: { name: true } },
      },
    });
    if (!program) {
      throw new BadRequestException([`Program with id: ${id}, not found.`]);
    }

    return program;
  }

  async update(id: string, { months, checkpointNames, monthDates, ...body }: UpdateProgramDto) {
    const before = await this.findOne(id);
    const beforeDates = programMonthDates(before, programMonths(before.checkpointNames));
    if (months !== undefined) await this.saveMonthlyPlan(id, { months, assignments: [] });
    const length = months ?? programMonths(before.checkpointNames);
    const requestedStart =
      body.startDate === undefined ? before.startDate : body.startDate ? new Date(body.startDate) : null;
    const saved = savedMonthDates(before.monthDates);
    const custom =
      monthDates !== undefined
        ? monthDates
        : saved.length && requestedStart && before.startDate
          ? shiftMonthDates(saved, daysBetween(startIsoOf(before.startDate) ?? '', startIsoOf(requestedStart) ?? ''))
          : saved.length
            ? saved
            : null;
    if (custom && !custom.length) throw new BadRequestException(['Add dates for at least Month 1.']);
    const dates = monthDatesFor(startIsoOf(requestedStart), length, custom);
    const problem = custom ? monthDatesProblem(dates) : null;
    if (problem) throw new BadRequestException([problem]);
    const datesMoved = JSON.stringify(beforeDates) !== JSON.stringify(dates);
    const customChanged = JSON.stringify(saved) !== JSON.stringify(custom ? dates : []);
    return this.prismaService.$transaction(async (tx) => {
      if (datesMoved) await this.moveWithMonths(tx, id, beforeDates, dates);
      return tx.program.update({
        where: { id },
        data: {
          ...body,
          ...(custom && { startDate: programStartDate(dates) }),
          ...(customChanged && { monthDates: custom ? dates : Prisma.DbNull }),
          ...(datesMoved && { endDate: programEndDate(dates) ?? before.endDate }),
          ...(months !== undefined && { savingsGoal: savingsGoalFor(resolveSetup(before.setup), length) }),
          updatedAt: new Date(),
          ...(checkpointNames && { checkpointNames: { set: checkpointNames } }),
        },
        include: {
          checkpointNames: true,
        },
      });
    });
  }

  private async moveWithMonths(
    tx: Prisma.TransactionClient,
    programId: string,
    before: MonthDates[],
    after: MonthDates[],
  ) {
    const moved = before
      .map((from, index) => ({ month: index + 1, from, to: after[index] }))
      .filter(({ from, to }) => to && (from.start !== to.start || from.end !== to.end));
    if (!moved.length) return;
    const byMonth = new Map(moved.map((item) => [item.month, item]));
    const months = [...byMonth.keys()];
    const target = (month: number, iso: string) => {
      const change = byMonth.get(month);
      if (!change) return iso;
      const moved = addDays(iso, daysBetween(change.from.start, change.to.start));
      return clampToMonth(iso, change.from) === iso ? clampToMonth(moved, change.to) : moved;
    };
    const tasks = await tx.requirement.findMany({
      where: { programId, month: { in: months }, dueAt: { not: null } },
      select: { id: true, month: true, dueAt: true },
    });
    for (const task of tasks) {
      if (!task.dueAt || !task.month) continue;
      const from = zonedDateInput(task.dueAt, DEFAULT_SESSION_TIME_ZONE);
      const to = target(task.month, from);
      if (to === from) continue;
      await tx.requirement.update({
        where: { id: task.id },
        data: {
          dueAt: zonedTimeToUtc(to, zonedTimeInput(task.dueAt, DEFAULT_SESSION_TIME_ZONE), DEFAULT_SESSION_TIME_ZONE),
          updatedAt: new Date(),
        },
      });
    }
    const sessions = await tx.programSession.findMany({
      where: { programId, month: { in: months } },
      select: { id: true, month: true, startsAt: true, endsAt: true, timeZone: true },
    });
    for (const session of sessions) {
      const from = zonedDateInput(session.startsAt, session.timeZone);
      const to = target(session.month, from);
      if (to === from) continue;
      const endDay = addDays(to, daysBetween(from, zonedDateInput(session.endsAt, session.timeZone)));
      await tx.programSession.update({
        where: { id: session.id },
        data: {
          startsAt: zonedTimeToUtc(to, zonedTimeInput(session.startsAt, session.timeZone), session.timeZone),
          endsAt: zonedTimeToUtc(endDay, zonedTimeInput(session.endsAt, session.timeZone), session.timeZone),
        },
      });
    }
  }

  async saveMonthlyPlan(
    programId: string,
    { months, assignments, newTasks = [], removedRequirementIds = [] }: SaveMonthlyPlanDto,
  ) {
    return this.prismaService.$transaction(async (tx) => {
      const program = await tx.program.findUnique({
        where: { id: programId },
        select: {
          checkpointNames: { select: { name: true } },
          Requirement: { select: { id: true, month: true, dueAt: true } },
        },
      });
      if (!program) throw new BadRequestException(['The program does not exist']);

      const assigned = new Map(assignments.map((assignment) => [assignment.requirementId, assignment]));
      const removed = new Set(removedRequirementIds);
      const programRequirementIds = new Set(program.Requirement.map(({ id }) => id));
      if ([...assigned.keys(), ...removed].some((id) => !programRequirementIds.has(id))) {
        throw new BadRequestException(['Every task must belong to this program.']);
      }
      if (
        [...assigned.values(), ...newTasks].some(({ month }) => month !== null && month !== undefined && month > months)
      ) {
        throw new BadRequestException([`Tasks can only be assigned to Month 1 through Month ${months}.`]);
      }
      const dueDates = new Map(program.Requirement.map(({ id, dueAt }) => [id, dueAt]));
      const remindsWithoutDueDate =
        [...assigned.values()].some(
          ({ requirementId, dueAt, reminderDaysBefore }) =>
            reminderDaysBefore != null && (dueAt === undefined ? !dueDates.get(requirementId) : !dueAt),
        ) || newTasks.some(({ dueAt, reminderDaysBefore }) => reminderDaysBefore != null && !dueAt);
      if (remindsWithoutDueDate) throw new BadRequestException(['A due date is required to schedule a reminder.']);
      const stranded = program.Requirement.filter(
        ({ id, month }) => !assigned.has(id) && !removed.has(id) && month !== null && month > months,
      );
      if (stranded.length) {
        throw new ConflictException([`Move or remove the tasks after Month ${months} before shortening the program.`]);
      }

      const monthNames = Array.from({ length: months }, (_, index) => `Month ${index + 1}`);
      await tx.checkpointName.createMany({
        data: monthNames.map((name, index) => ({ name, type: 'Savings' as const, sequence: index + 1 })),
        skipDuplicates: true,
      });
      const otherNames = program.checkpointNames.filter(({ name }) => !monthNumber(name)).map(({ name }) => ({ name }));
      await tx.program.update({
        where: { id: programId },
        data: {
          updatedAt: new Date(),
          checkpointNames: { set: [...otherNames, ...monthNames.map((name) => ({ name }))] },
        },
      });
      if (removed.size) await tx.requirement.deleteMany({ where: { id: { in: [...removed] }, programId } });
      for (const [id, { month, name, dueAt, educationalContentId, reminderDaysBefore, requiresReview }] of assigned) {
        if (removed.has(id)) continue;
        await tx.requirement.update({
          where: { id },
          data: {
            month: month ?? null,
            updatedAt: new Date(),
            ...(name !== undefined && { name: name.trim() }),
            ...(reminderDaysBefore !== undefined && { reminderDaysBefore }),
            ...(requiresReview !== undefined && { requiresReview }),
            ...(dueAt !== undefined && { dueAt, ...(dueAt === null && { reminderDaysBefore: null }) }),
            ...(educationalContentId !== undefined && { educationalContentId }),
          },
        });
      }
      const created = [];
      for (const task of newTasks) {
        created.push(
          await tx.requirement.create({
            data: {
              programId,
              name: task.name.trim(),
              month: task.month,
              dueAt: task.dueAt ?? null,
              educationalContentId: task.educationalContentId ?? null,
              reminderDaysBefore: task.reminderDaysBefore ?? null,
              requiresReview: task.requiresReview ?? true,
            },
            select: {
              id: true,
              name: true,
              dueAt: true,
              month: true,
              educationalContentId: true,
              reminderDaysBefore: true,
              requiresReview: true,
            },
          }),
        );
      }
      return {
        months,
        assignments: [...assigned.keys()]
          .filter((id) => !removed.has(id))
          .map((requirementId) => ({ requirementId, month: assigned.get(requirementId)?.month ?? null })),
        created,
        removedRequirementIds: [...removed],
      };
    });
  }

  async getFrequentTasks(programId: string) {
    const partnerId = await this.getPartnerId(programId);
    return this.prismaService.frequentTask.findMany({
      where: { partnerId },
      select: { id: true, name: true, educationalContentId: true },
      orderBy: { name: 'asc' },
    });
  }

  async addFrequentTask(programId: string, { name, educationalContentId }: SaveFrequentTaskDto) {
    const partnerId = await this.getPartnerId(programId);
    const trimmed = name.trim();
    return this.prismaService.frequentTask.upsert({
      where: { partnerId_name: { partnerId, name: trimmed } },
      create: { partnerId, name: trimmed, educationalContentId: educationalContentId ?? null },
      update: { educationalContentId: educationalContentId ?? null },
      select: { id: true, name: true, educationalContentId: true },
    });
  }

  async removeFrequentTask(programId: string, taskId: string) {
    const partnerId = await this.getPartnerId(programId);
    const { count } = await this.prismaService.frequentTask.deleteMany({ where: { id: taskId, partnerId } });
    if (!count) throw new BadRequestException(['That frequently used task does not exist.']);
    return { id: taskId };
  }

  async isUserInProgram(userId: string, programId: string) {
    const result = await this.prismaService.usersOnPrograms.findFirst({
      where: {
        userId: userId,
        programId: programId,
      },
    });
    return result !== null;
  }

  async remove(id: string) {
    const program = await this.prismaService.program.findUnique({
      where: { id },
      select: { Requirement: true, UsersOnPrograms: true },
    });
    if (!program) {
      throw new BadRequestException(['The program does not exist']);
    }
    if (program?.Requirement.length) {
      throw new BadRequestException(['Cannot delete program. Linked requirements must be removed']);
    }
    if (program?.UsersOnPrograms.length) {
      throw new BadRequestException(['Cannot delete program. Linked program users must be removed']);
    }
    try {
      const receipts = await this.prismaService.image.findMany({
        where: { checkpoint: { programId: id } },
        select: { path: true },
      });
      const [, , deleted] = await this.prismaService.$transaction([
        this.prismaService.image.deleteMany({ where: { checkpoint: { programId: id } } }),
        this.prismaService.checkpoint.deleteMany({ where: { programId: id } }),
        this.prismaService.program.delete({ where: { id } }),
      ]);
      receipts.forEach(({ path }) => void unlink(imageAbsPath(path)).catch(() => undefined));
      return deleted;
    } catch (error: any) {
      throw new BadRequestException([error?.message || 'Failed to delete program']);
    }
  }

  async clone(id: string, name: string) {
    const program = await this.prismaService.program.findUnique({
      where: { id },
      include: {
        checkpointNames: { select: { name: true } },
        Requirement: true,
      },
    });
    if (!program) {
      throw new BadRequestException([`Program with id: ${id}, not found.`]);
    }
    if (!program.isTemplate) {
      throw new BadRequestException(['Only DEFAULT or TEMPLATE programs can be cloned']);
    }

    try {
      const cloned = await this.prismaService.program.create({
        data: {
          name,
          description: program.description,
          partnerId: program.partnerId,
          startDate: program.startDate,
          endDate: program.endDate,
          checkpointNames: {
            connect: program.checkpointNames,
          },
        },
      });

      if (program.Requirement.length) {
        await this.prismaService.requirement.createMany({
          data: program.Requirement.map((r) => ({
            name: r.name,
            programId: cloned.id,
            educationalContentId: r.educationalContentId,
          })),
        });
      }

      return cloned;
    } catch (error: any) {
      throw new BadRequestException([error?.message || 'Failed to create cloned program']);
    }
  }
}
