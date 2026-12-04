import { CheckpointsService } from '@mas/backend-checkpoints';
import { MailService } from '@mas/backend-mail';
import { RequirementRemindersService } from '@mas/backend-requirements';
import { PrismaService } from '@mas/backend-prisma';
import { formatCurrency, imageAbsPath, imageRelPath } from '@mas/backend-shared';
import {
  DEFAULT_SESSION_TIME_ZONE,
  FINAL_STAGE,
  monthDatesFor,
  payoutStages,
  resolveSetup,
  UserFull,
  UsersOnProgramsWithName,
  zonedDateInput,
} from '@mas/models';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  StreamableFile,
  UnauthorizedException,
} from '@nestjs/common';
import { createReadStream, unlink } from 'node:fs';
import { Prisma, UsersOnPrograms } from '@mas/prisma-client';
import * as ExcelJS from 'exceljs';
import { CreateUsersOnProgramsDto } from './dto/create-users-on-programs.dto';
import { UpdateUsersOnProgramsDto } from './dto/update-users-on-programs.dto';
import { VerifyRequirementDto } from './dto/verify-requirement.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';

const COMPLETION_SELECT = {
  requirementId: true,
  completedAt: true,
  completedById: true,
  verifiedAt: true,
  verifiedBy: { select: { id: true, firstName: true, lastName: true } },
} as const;

const PROOF_SELECT = { select: { id: true, name: true, type: true }, orderBy: { createdAt: 'asc' } } as const;

export const MAX_PAYMENT_PROOFS = 10;

type EnrollmentDetails = Omit<
  Prisma.UsersOnProgramsUncheckedCreateInput,
  'userId' | 'programId' | 'createdAt' | 'updatedAt' | 'requirementReminders'
>;

const isJsonObject = (value: Prisma.JsonValue | undefined): value is Prisma.JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const keptText = (value: Prisma.JsonValue | undefined) => (typeof value === 'string' ? value : undefined);
const keptFlag = (value: Prisma.JsonValue | undefined) => (typeof value === 'boolean' ? value : undefined);
const keptNumber = (value: Prisma.JsonValue | undefined) => (typeof value === 'number' ? value : undefined);

const savedEnrollmentDetails = (row: UsersOnPrograms): Prisma.InputJsonObject => ({
  married: row.married,
  educationStatus: row.educationStatus,
  militaryStatus: row.militaryStatus,
  placeOfEmployment: row.placeOfEmployment,
  jobTitle: row.jobTitle,
  annualIncome: row.annualIncome,
  monthsEmployed: row.monthsEmployed,
  address: row.address,
  start: row.start?.toISOString() ?? null,
  end: row.end?.toISOString() ?? null,
  birthdate: row.birthdate?.toISOString() ?? null,
  phone: row.phone,
  gender: row.gender,
  race: row.race,
  creditScoreIncentive: row.creditScoreIncentive,
  totalAmountPaidOut: row.totalAmountPaidOut,
  paidDate: row.paidDate?.toISOString() ?? null,
  graduated: row.graduated,
  inactive: row.inactive,
});

const enrollmentDetails = (
  requested: Omit<CreateUsersOnProgramsDto, 'userId' | 'programId' | 'requirementStatus'>,
  saved: Prisma.JsonValue | undefined,
): EnrollmentDetails => {
  const kept = isJsonObject(saved) ? saved : {};
  return {
    married: requested.married ?? keptFlag(kept['married']),
    educationStatus: requested.educationStatus ?? keptText(kept['educationStatus']),
    militaryStatus: requested.militaryStatus ?? keptFlag(kept['militaryStatus']),
    placeOfEmployment: requested.placeOfEmployment ?? keptText(kept['placeOfEmployment']),
    jobTitle: keptText(kept['jobTitle']),
    annualIncome: requested.annualIncome ?? keptNumber(kept['annualIncome']),
    monthsEmployed: requested.monthsEmployed ?? keptNumber(kept['monthsEmployed']),
    address: requested.address ?? keptText(kept['address']),
    start: requested.start ?? keptText(kept['start']),
    end: requested.end ?? keptText(kept['end']),
    birthdate: requested.birthdate ?? keptText(kept['birthdate']),
    phone: requested.phone ?? keptText(kept['phone']),
    gender: requested.gender ?? keptText(kept['gender']),
    race: requested.race ?? keptText(kept['race']),
    creditScoreIncentive: requested.creditScoreIncentive ?? keptFlag(kept['creditScoreIncentive']),
    totalAmountPaidOut: requested.totalAmountPaidOut ?? keptNumber(kept['totalAmountPaidOut']),
    paidDate: requested.paidDate ?? keptText(kept['paidDate']),
    graduated: requested.graduated ?? keptFlag(kept['graduated']),
    inactive: requested.inactive ?? keptFlag(kept['inactive']),
  };
};

const proofRows = (files: Express.Multer.File[]) =>
  files.map((file) => ({ name: file.originalname, type: file.mimetype, path: imageRelPath(file.path) }));

const PAYMENT_SELECT = {
  id: true,
  createdAt: true,
  userId: true,
  amount: true,
  paidAt: true,
  checkNumber: true,
  paidBy: true,
  note: true,
  proofs: PROOF_SELECT,
  notifiedAt: true,
  proofViewedAt: true,
  stage: true,
  recordedBy: { select: { id: true, firstName: true, lastName: true } },
} as const;

const MY_PAYMENT_SELECT = {
  id: true,
  amount: true,
  paidAt: true,
  checkNumber: true,
  paidBy: true,
  proofs: PROOF_SELECT,
  stage: true,
} as const;

const ONE_PAYMENT = 'This payout has already been recorded. Open the payment to edit it or add proof.';

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

const monthNumber = (name: string) => Number(/^month\s+(\d+)$/i.exec(name.trim())?.[1] ?? 0);

type RequirementCalendarAccess = Partial<Pick<UserFull, 'role' | 'partnerId'>>;

const EXCEL_COLUMN_KEYS: (keyof UsersOnProgramsWithName)[] = [
  'birthdate',
  'phone',
  'gender',
  'race',
  'married',
  'educationStatus',
  'militaryStatus',
  'placeOfEmployment',
  'annualIncome',
  'monthsEmployed',
  'address',
  'start',
  'end',
  'graduated',
  'inactive',
  'creditScoreIncentive',
  'totalAmountPaidOut',
  'paidDate',
];

@Injectable()
export class UsersOnProgramsService {
  async getTaskReview(programId: string) {
    const [program, requirements, enrollments] = await Promise.all([
      this.prisma.program.findUnique({
        where: { id: programId },
        select: { startDate: true, monthDates: true, checkpointNames: { select: { name: true } } },
      }),
      this.prisma.requirement.findMany({
        where: { programId },
        select: {
          id: true,
          name: true,
          dueAt: true,
          month: true,
          educationalContentId: true,
          reminderDaysBefore: true,
          requiresReview: true,
        },
        orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { name: 'asc' }],
      }),
      this.prisma.usersOnPrograms.findMany({
        where: { programId },
        select: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              requirementCompletions: { where: { programId }, select: COMPLETION_SELECT },
              checkpoints: {
                where: { programId },
                select: {
                  id: true,
                  name: true,
                  savedMoney: true,
                  reportedSavedMoney: true,
                  savingsConfirmedAt: true,
                  savingsRejectedAt: true,
                  savingsConfirmedBy: { select: { firstName: true, lastName: true } },
                  creditScore: true,
                  application: true,
                  updatedAt: true,
                  images: {
                    select: { id: true, name: true, type: true, imageVerified: true, createdAt: true },
                    orderBy: { createdAt: 'asc' },
                  },
                },
                orderBy: { updatedAt: 'desc' },
              },
            },
          },
        },
        orderBy: { user: { lastName: 'asc' } },
      }),
    ]);
    const months = (program?.checkpointNames ?? [])
      .map(({ name }) => ({ name, number: monthNumber(name) }))
      .filter(({ number }) => number > 0)
      .sort((a, b) => a.number - b.number);
    return {
      startDate: program?.startDate ?? null,
      monthDates: monthDatesFor(
        program?.startDate ? zonedDateInput(program.startDate, DEFAULT_SESSION_TIME_ZONE) : null,
        months.length ? months[months.length - 1].number : 0,
        program?.monthDates,
      ),
      months,
      requirements,
      participants: enrollments.map(({ user: { requirementCompletions, checkpoints, ...user } }) => ({
        ...user,
        requirementStatus: requirementCompletions.map(({ requirementId }) => requirementId),
        completions: requirementCompletions,
        checkpoints,
      })),
    };
  }

  async verifyRequirement(
    programId: string,
    userId: string,
    requirementId: string,
    reviewerId: string,
    body: VerifyRequirementDto,
  ) {
    if (!body.completedAt) {
      if (!body.verified) throw new BadRequestException(['Only a completed task can be marked as not reviewed.']);
      await this.assertParticipantTask(programId, userId, requirementId);
      return this.prisma.requirementCompletion.upsert({
        where: { userId_programId_requirementId: { userId, programId, requirementId } },
        create: {
          userId,
          programId,
          requirementId,
          completedById: reviewerId,
          verifiedAt: new Date(),
          verifiedById: reviewerId,
        },
        update: { verifiedAt: new Date(), verifiedById: reviewerId },
        select: COMPLETION_SELECT,
      });
    }
    const completedAt = body.completedAt;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.requirementCompletion.updateMany({
        where: {
          programId,
          userId,
          requirementId,
          completedAt: new Date(completedAt),
          requirement: { programId },
        },
        data: body.verified
          ? { verifiedAt: new Date(), verifiedById: reviewerId }
          : { verifiedAt: null, verifiedById: null },
      });
      if (updated.count !== 1)
        throw new ConflictException(
          'This submission changed or is no longer complete. Refresh the task list before reviewing it.',
        );
      const completion = await tx.requirementCompletion.findUnique({
        where: { userId_programId_requirementId: { userId, programId, requirementId } },
        select: COMPLETION_SELECT,
      });
      if (!completion) throw new ConflictException('This submission is no longer available. Refresh the task list.');
      return completion;
    });
  }

  async completeForParticipant(programId: string, userId: string, requirementId: string, staffId: string) {
    await this.assertParticipantTask(programId, userId, requirementId);
    return this.prisma.requirementCompletion.upsert({
      where: { userId_programId_requirementId: { userId, programId, requirementId } },
      create: { userId, programId, requirementId, completedById: staffId },
      update: {},
      select: COMPLETION_SELECT,
    });
  }

  async uncompleteForParticipant(programId: string, userId: string, requirementId: string) {
    await this.assertParticipantTask(programId, userId, requirementId);
    await this.removeCompletion(userId, programId, requirementId);
    return { requirementId };
  }

  async getPayments(programId: string) {
    return this.prisma.participantPayment.findMany({
      where: { programId },
      select: PAYMENT_SELECT,
      orderBy: { paidAt: 'desc' },
    });
  }

  async recordPayment(
    programId: string,
    userId: string,
    staffId: string,
    body: RecordPaymentDto,
    proofs: Express.Multer.File[],
  ) {
    const enrollment = await this.prisma.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: { totalAmountPaidOut: true, paidDate: true },
    });
    if (!enrollment) throw new BadRequestException(['This participant is not in the program.']);
    const stage = body.stage ?? FINAL_STAGE;
    const program = await this.prisma.program.findUnique({ where: { id: programId }, select: { setup: true } });
    if (!payoutStages(resolveSetup(program?.setup)).some(({ key }) => key === stage)) {
      throw new BadRequestException(['This program does not have that payout.']);
    }
    const existing = await this.prisma.participantPayment.findUnique({
      where: { programId_userId_stage: { programId, userId, stage } },
      select: { id: true },
    });
    if (existing) throw new ConflictException([ONE_PAYMENT]);
    const paidAt = new Date(body.paidAt);
    const amount = Number(body.amount);
    const [payment] = await this.prisma
      .$transaction([
        this.prisma.participantPayment.create({
          data: {
            userId,
            programId,
            amount,
            paidAt,
            checkNumber: body.checkNumber?.trim() || null,
            paidBy: body.paidBy?.trim() || null,
            note: body.note?.trim() || null,
            proofs: { create: proofRows(proofs) },
            recordedById: staffId,
            stage,
          },
          select: PAYMENT_SELECT,
        }),
        this.prisma.usersOnPrograms.update({
          where: { userId_programId: { userId, programId } },
          data: {
            totalAmountPaidOut: { increment: amount },
            paidDate: enrollment.paidDate && enrollment.paidDate > paidAt ? enrollment.paidDate : paidAt,
            updatedAt: new Date(),
          },
        }),
      ])
      .catch((error: unknown) => {
        throw isUniqueViolation(error) ? new ConflictException([ONE_PAYMENT]) : error;
      });
    return this.notifyParticipant(payment);
  }

  async updatePayment(programId: string, paymentId: string, body: UpdatePaymentDto) {
    const current = await this.findPayment(programId, paymentId);
    const amount = body.amount === undefined ? current.amount : Number(body.amount);
    const paidAt = body.paidAt === undefined ? current.paidAt : new Date(body.paidAt);
    const text = (value: string | undefined) => (value === undefined ? undefined : value.trim() || null);
    const [payment] = await this.prisma.$transaction([
      this.prisma.participantPayment.update({
        where: { id: paymentId },
        data: {
          amount,
          paidAt,
          checkNumber: text(body.checkNumber),
          paidBy: text(body.paidBy),
          note: text(body.note),
        },
        select: PAYMENT_SELECT,
      }),
      this.prisma.usersOnPrograms.update({
        where: { userId_programId: { userId: current.userId, programId } },
        data: {
          totalAmountPaidOut: { increment: amount - current.amount },
          paidDate: paidAt,
          updatedAt: new Date(),
        },
      }),
    ]);
    return payment;
  }

  async addPaymentProofs(programId: string, paymentId: string, files: Express.Multer.File[]) {
    await this.findPayment(programId, paymentId);
    const count = await this.prisma.paymentProof.count({ where: { paymentId } });
    if (count + files.length > MAX_PAYMENT_PROOFS) {
      throw new BadRequestException([`A payment can have up to ${MAX_PAYMENT_PROOFS} proof files.`]);
    }
    return this.prisma.participantPayment.update({
      where: { id: paymentId },
      data: { proofs: { create: proofRows(files) }, proofViewedAt: null },
      select: PAYMENT_SELECT,
    });
  }

  async removePaymentProof(programId: string, paymentId: string, proofId: string) {
    await this.findPayment(programId, paymentId);
    const proofs = await this.prisma.paymentProof.findMany({ where: { paymentId }, select: { id: true, path: true } });
    const proof = proofs.find(({ id }) => id === proofId);
    if (!proof) throw new BadRequestException(['This proof no longer exists.']);
    if (proofs.length === 1) throw new BadRequestException(['Keep at least one proof of payment.']);
    await this.prisma.paymentProof.delete({ where: { id: proofId } });
    unlink(imageAbsPath(proof.path), () => undefined);
    return this.prisma.participantPayment.findUniqueOrThrow({ where: { id: paymentId }, select: PAYMENT_SELECT });
  }

  async getMyPayout(programId: string, userId: string) {
    const enrollment = await this.prisma.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: { program: { select: { savingsGoal: true, setup: true } } },
    });
    if (!enrollment) throw new UnauthorizedException(['You are not in this program.']);
    const payments = await this.prisma.participantPayment.findMany({
      where: { programId, userId },
      select: MY_PAYMENT_SELECT,
      orderBy: { paidAt: 'asc' },
    });
    return {
      savingsGoal: enrollment.program.savingsGoal,
      setup: resolveSetup(enrollment.program.setup),
      payment: payments.find(({ stage }) => stage === FINAL_STAGE) ?? null,
      payments,
    };
  }

  async getMyPayoutProof(programId: string, userId: string, proofId: string) {
    const proof = await this.prisma.paymentProof.findFirst({
      where: { id: proofId, payment: { programId, userId } },
      select: { name: true, type: true, path: true, payment: { select: { id: true, proofViewedAt: true } } },
    });
    if (!proof) throw new BadRequestException(['This proof of payment does not exist.']);
    if (!proof.payment.proofViewedAt) {
      await this.prisma.participantPayment.update({
        where: { id: proof.payment.id },
        data: { proofViewedAt: new Date() },
      });
    }
    return this.proofFile(proof);
  }

  async getPaymentProof(programId: string, paymentId: string, proofId: string) {
    const proof = await this.prisma.paymentProof.findFirst({
      where: { id: proofId, paymentId, payment: { programId } },
      select: { name: true, type: true, path: true },
    });
    if (!proof) throw new BadRequestException(['This proof of payment does not exist.']);
    return this.proofFile(proof);
  }

  private proofFile({ name, type, path }: { name: string; type: string; path: string }) {
    return new StreamableFile(createReadStream(imageAbsPath(path)), {
      type,
      disposition: `inline; filename="${name.replace(/"/g, '')}"`,
    });
  }

  private async findPayment(programId: string, paymentId: string) {
    const payment = await this.prisma.participantPayment.findFirst({
      where: { id: paymentId, programId },
      select: { userId: true, amount: true, paidAt: true },
    });
    if (!payment) throw new BadRequestException(['This payment does not exist.']);
    return payment;
  }

  private async notifyParticipant<T extends { id: string }>(payment: T) {
    const details = await this.prisma.participantPayment.findUnique({
      where: { id: payment.id },
      select: {
        amount: true,
        paidAt: true,
        programId: true,
        user: { select: { email: true, firstName: true } },
        program: { select: { name: true } },
      },
    });
    if (!details) return payment;
    try {
      await this.mailService.sendPaymentRecorded({
        email: details.user.email,
        firstName: details.user.firstName,
        programName: details.program.name,
        amount: details.amount,
        paidAt: details.paidAt,
        programId: details.programId,
      });
      return await this.prisma.participantPayment.update({
        where: { id: payment.id },
        data: { notifiedAt: new Date() },
        select: PAYMENT_SELECT,
      });
    } catch (error) {
      this.logger.warn(`Payment ${payment.id} was saved, but the participant email could not be sent.`, error);
      return payment;
    }
  }

  private async assertParticipantTask(programId: string, userId: string, requirementId: string) {
    const [enrollment, requirement] = await Promise.all([
      this.prisma.usersOnPrograms.findUnique({
        where: { userId_programId: { userId, programId } },
        select: { userId: true },
      }),
      this.prisma.requirement.findUnique({ where: { id: requirementId }, select: { programId: true } }),
    ]);
    if (!enrollment) throw new BadRequestException(['This participant is not in the program.']);
    if (!requirement || requirement.programId !== programId)
      throw new BadRequestException(['This requirement does not belong to the selected program.']);
  }

  private async removeCompletion(userId: string, programId: string, requirementId: string) {
    await this.prisma.requirementCompletion.deleteMany({ where: { userId, programId, requirementId } });
  }

  private readonly logger = new Logger(UsersOnProgramsService.name);

  constructor(
    private prisma: PrismaService,
    private checkpointsService: CheckpointsService,
    private requirementRemindersService: RequirementRemindersService,
    private mailService: MailService,
  ) {}

  private async validateRequirements(programId: string, requirementIds: string[]) {
    const ids = [...new Set(requirementIds)];
    if (!ids.length) return;
    const requirements = await this.prisma.requirement.findMany({
      where: { programId, id: { in: ids } },
      select: { id: true },
    });
    if (requirements.length !== ids.length)
      throw new BadRequestException('A requirement does not belong to this program.');
  }

  async getUsersOnPrograms(programId: string) {
    const usersOnPrograms = await this.prisma.usersOnPrograms.findMany({
      where: {
        programId,
      },
      include: {
        user: {
          select: { email: true, firstName: true, lastLogin: true, lastName: true, bio: true },
        },
        program: {
          select: {
            Requirement: {
              select: {
                id: true,
              },
            },
          },
        },
      },
      orderBy: { user: { firstName: 'asc' } },
    });
    const listCompletions = await this.prisma.requirementCompletion.findMany({
      where: { programId, userId: { in: usersOnPrograms.map(({ userId }) => userId) } },
      select: { userId: true, requirementId: true },
    });
    const usersTotalSavedMap = await this.checkpointsService.getTotalAmountSaved(
      programId,
      usersOnPrograms.map((val) => val.userId),
    );

    const retUsersOnPrograms: UsersOnProgramsWithName[] = usersOnPrograms.map((data) => {
      const { user, ...rest } = data;
      const completedRequirementIds = [
        ...new Set(
          listCompletions.filter(({ userId }) => userId === data.userId).map(({ requirementId }) => requirementId),
        ),
      ];

      return {
        ...rest,
        ...user,
        completedRequirementIds,
        requirementStatus: completedRequirementIds,
        totalAmountSaved: usersTotalSavedMap[data.userId],
      };
    });

    return retUsersOnPrograms;
  }

  async getUserOnProgram(programId: string, userId: string) {
    const enrollment = await this.prisma.usersOnPrograms.findUnique({
      where: {
        userId_programId: {
          userId: userId,
          programId: programId,
        },
      },
      include: {
        user: {
          select: { firstName: true, lastName: true },
        },
        program: {
          select: {
            name: true,
            Requirement: {
              include: {
                EducationalContent: true,
              },
            },
          },
        },
      },
    });
    if (!enrollment) return null;
    const [requirementCompletions, checkpoints] = await Promise.all([
      this.prisma.requirementCompletion.findMany({
        where: { programId, userId },
        select: { requirementId: true, completedAt: true },
      }),
      this.prisma.checkpoint.findMany({
        where: { programId, userId },
        include: { checkpointName: true, images: true },
        orderBy: [{ checkpointName: { sequence: 'asc' } }],
      }),
    ]);
    return {
      ...enrollment,
      requirementCompletions,
      checkpoints,
      requirementStatus: requirementCompletions.map(({ requirementId }) => requirementId),
    };
  }

  async getParticipantRequirements(userId: string, access: RequirementCalendarAccess = {}) {
    const requirementSelect = {
      where: { dueAt: { not: null } },
      select: { id: true, name: true, dueAt: true },
      orderBy: { dueAt: 'asc' },
    } satisfies Prisma.RequirementFindManyArgs;
    const enrollments = await this.prisma.usersOnPrograms.findMany({
      where: { userId },
      select: {
        program: { select: { id: true, name: true, Requirement: requirementSelect } },
      },
    });
    const userCompletions = await this.prisma.requirementCompletion.findMany({
      where: { userId, programId: { in: enrollments.map(({ program }) => program.id) } },
      select: { programId: true, requirementId: true },
    });

    const enrolledRequirements = enrollments.flatMap(({ program }) => {
      const completedIds = new Set(
        userCompletions.filter(({ programId }) => programId === program.id).map(({ requirementId }) => requirementId),
      );

      return program.Requirement.map((requirement) => ({
        id: requirement.id,
        name: requirement.name,
        programId: program.id,
        programName: program.name,
        dueAt: requirement.dueAt,
        isCompleted: completedIds.has(requirement.id),
        canComplete: true,
        isEnrolled: true,
      }));
    });

    const managedScope =
      access.role === 'Administrator'
        ? {}
        : access.role === 'Partner_Staff' && access.partnerId
          ? { partnerId: access.partnerId }
          : null;
    if (!managedScope) {
      return enrolledRequirements;
    }

    const managedPrograms = await this.prisma.program.findMany({
      where: {
        ...managedScope,
        isTemplate: false,
        id: { notIn: enrollments.map(({ program }) => program.id) },
      },
      select: { id: true, name: true, Requirement: requirementSelect },
    });

    return [
      ...enrolledRequirements,
      ...managedPrograms.flatMap((program) =>
        program.Requirement.map((requirement) => ({
          id: requirement.id,
          name: requirement.name,
          programId: program.id,
          programName: program.name,
          dueAt: requirement.dueAt,
          isCompleted: false,
          canComplete: false,
          isEnrolled: false,
        })),
      ),
    ];
  }

  async completeRequirement(userId: string, programId: string, requirementId: string) {
    const userOnProgram = await this.prisma.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: { userId: true },
    });

    if (!userOnProgram) {
      throw new UnauthorizedException(["You can only complete requirements for programs you're enrolled in."]);
    }

    const requirement = await this.prisma.requirement.findUnique({
      where: { id: requirementId },
      select: { programId: true, actionInstructions: true },
    });

    if (!requirement || requirement.programId !== programId) {
      throw new BadRequestException(['This requirement does not belong to the selected program.']);
    }

    return this.prisma.requirementCompletion.upsert({
      where: {
        userId_programId_requirementId: { userId, programId, requirementId },
      },
      create: { userId, programId, requirementId },
      update: {},
      select: { requirementId: true, completedAt: true },
    });
  }

  async uncompleteRequirement(userId: string, programId: string, requirementId: string) {
    const enrollment = await this.prisma.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: { userId: true },
    });
    if (!enrollment) {
      throw new UnauthorizedException(["You can only update requirements for programs you're enrolled in."]);
    }
    const requirement = await this.prisma.requirement.findUnique({
      where: { id: requirementId },
      select: { programId: true, actionInstructions: true },
    });
    if (!requirement || requirement.programId !== programId) {
      throw new BadRequestException(['This requirement does not belong to the selected program.']);
    }
    await this.removeCompletion(userId, programId, requirementId);
    return { requirementId };
  }

  async addUsersOnPrograms(createUsersOnProgramsDto: CreateUsersOnProgramsDto) {
    const { requirementStatus = [], ...membershipData } = createUsersOnProgramsDto;
    await this.validateRequirements(membershipData.programId, requirementStatus);
    const user = await this.prisma.user.findFirst({
      where: {
        id: createUsersOnProgramsDto.userId,
      },
    });

    if (!user) {
      throw new BadRequestException([`User ${createUsersOnProgramsDto.userId} does not exist`]);
    }

    const existingAlly = await this.prisma.alliesOnPrograms.findUnique({
      where: {
        userId_programId: {
          userId: createUsersOnProgramsDto.userId,
          programId: createUsersOnProgramsDto.programId,
        },
      },
      include: {
        user: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    if (existingAlly) {
      throw new BadRequestException([
        `${existingAlly.user.firstName} ${existingAlly.user.lastName} is already an ally in this program and cannot be added as a user`,
      ]);
    }

    const existingUserOnProgram = await this.prisma.usersOnPrograms.findUnique({
      where: {
        userId_programId: {
          userId: createUsersOnProgramsDto.userId,
          programId: createUsersOnProgramsDto.programId,
        },
      },
      include: {
        user: {
          select: { firstName: true, lastName: true },
        },
        program: {
          select: { name: true },
        },
      },
    });

    if (existingUserOnProgram) {
      throw new BadRequestException([
        `${existingUserOnProgram.user.firstName} ${existingUserOnProgram.user.lastName} is already in the ${existingUserOnProgram.program.name} program`,
      ]);
    }
    try {
      const key = { userId_programId: { userId: membershipData.userId, programId: membershipData.programId } };
      const former = await this.prisma.formerParticipant.findUnique({ where: key });
      const createdUserOnProgram = await this.prisma.usersOnPrograms.create({
        data: {
          ...enrollmentDetails(membershipData, former?.details),
          userId: membershipData.userId,
          programId: membershipData.programId,
        },
        include: {
          user: {
            select: { email: true, firstName: true, lastName: true },
          },
        },
      });
      if (former) await this.prisma.formerParticipant.delete({ where: key });
      const { user, ...rest } = createdUserOnProgram;
      const checkpointNames = await this.prisma.checkpointName.findMany({
        select: {
          name: true,
        },
        where: {
          Program: { some: { id: createUsersOnProgramsDto.programId } },
        },
      });
      const { userId: newUserId, programId: newProgramId } = createUsersOnProgramsDto;
      await this.prisma.requirementCompletion.createMany({
        data: [...new Set(requirementStatus)].map((requirementId) => ({
          userId: newUserId,
          programId: newProgramId,
          requirementId,
        })),
        skipDuplicates: true,
      });
      const kept = await this.prisma.checkpoint.findMany({
        where: { userId: newUserId, programId: newProgramId },
        select: { name: true },
      });
      const keptNames = new Set(kept.map(({ name }) => name));
      await this.prisma.checkpoint.createMany({
        data: checkpointNames
          .filter(({ name }) => !keptNames.has(name))
          .map(({ name }) => ({ userId: newUserId, programId: newProgramId, name })),
      });
      const restored = await this.prisma.requirementCompletion.findMany({
        where: { userId: newUserId, programId: newProgramId },
        select: { requirementId: true },
      });
      const completedIds = [...new Set(restored.map(({ requirementId }) => requirementId))];
      await this.requirementRemindersService.reconcileUserProgram(
        createUsersOnProgramsDto.programId,
        createUsersOnProgramsDto.userId,
      );
      return {
        ...rest,
        ...user,
        completedRequirementIds: completedIds,
        requirementStatus: completedIds,
      };
    } catch (error: any) {
      throw new BadRequestException([error?.message || 'Failed to add user to program']);
    }
  }

  async patchUsersOnPrograms(userId: string, programId: string, updateUsersOnProgramsDto: UpdateUsersOnProgramsDto) {
    const { requirementStatus, ...membershipData } = updateUsersOnProgramsDto;
    if (requirementStatus) await this.validateRequirements(programId, requirementStatus);
    const existingUserOnProgram = await this.prisma.usersOnPrograms.findUnique({
      where: {
        userId_programId: {
          userId,
          programId,
        },
      },
    });

    if (!existingUserOnProgram) {
      throw new BadRequestException([`User ${userId} on program ${programId} not found`]);
    }
    try {
      const updatedUserOnProgram = await this.prisma.usersOnPrograms.update({
        where: { userId_programId: { userId, programId } },
        data: { ...membershipData, updatedAt: new Date() },
        include: {
          user: {
            select: { firstName: true, lastName: true },
          },
        },
      });
      if (requirementStatus) {
        await this.prisma.$transaction([
          this.prisma.requirementCompletion.deleteMany({
            where: { userId, programId, requirementId: { notIn: requirementStatus } },
          }),
          this.prisma.requirementCompletion.createMany({
            data: [...new Set(requirementStatus)].map((requirementId) => ({ userId, programId, requirementId })),
            skipDuplicates: true,
          }),
        ]);
      }
      const requirementCompletions = await this.prisma.requirementCompletion.findMany({
        where: { userId, programId },
        select: { requirementId: true },
      });
      const userTotalSavedMap = await this.checkpointsService.getTotalAmountSaved(programId, [userId]);
      const { user, ...rest } = updatedUserOnProgram;

      return {
        ...rest,
        ...user,
        requirementStatus: requirementCompletions.map(({ requirementId }) => requirementId),
        completedRequirementIds: [...new Set([...requirementCompletions.map(({ requirementId }) => requirementId)])],
        totalAmountSaved: userTotalSavedMap[userId],
      };
    } catch (error: any) {
      throw new BadRequestException([error?.message || 'Failed to update user on program']);
    }
  }

  async deleteUsersOnPrograms(userId: string, programId: string) {
    try {
      const existingUserOnProgram = await this.prisma.usersOnPrograms.findUnique({
        where: {
          userId_programId: {
            userId,
            programId,
          },
        },
      });

      if (!existingUserOnProgram) {
        throw new BadRequestException([`User ${userId} on program ${programId} not found`]);
      }

      const details = savedEnrollmentDetails(existingUserOnProgram);
      const [, deletedUserOnProgram] = await this.prisma.$transaction([
        this.prisma.formerParticipant.upsert({
          where: { userId_programId: { userId, programId } },
          create: { userId, programId, details },
          update: { details, removedAt: new Date() },
        }),
        this.prisma.usersOnPrograms.delete({
          where: { userId_programId: { userId, programId } },
          include: {
            user: {
              select: { firstName: true, lastName: true },
            },
          },
        }),
      ]);
      const { user, ...rest } = deletedUserOnProgram;

      return { ...rest, ...user };
    } catch (error: any) {
      const isFkViolation = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
      const messageHasRestrict = typeof error?.message === 'string' && error.message.includes('violates RESTRICT');

      if (isFkViolation || messageHasRestrict) {
        throw new BadRequestException(['We could not remove this person from the program. Please try again.']);
      } else {
        throw new BadRequestException([error?.message || 'Failed to delete user from program']);
      }
    }
  }

  async generateExcel(programId: string): Promise<Buffer> {
    const program = await this.prisma.program.findFirst({
      where: {
        id: programId,
      },
      include: {
        Requirement: true,
      },
    });

    if (!program) {
      throw new BadRequestException(`Program with ID ${programId} not found`);
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(`${program.name}-users`);

    const headerRow = [
      'First Name',
      'Last Name',
      'Total Amount Saved',
      ...program.Requirement.map((requirement) => requirement.name),
      ...EXCEL_COLUMN_KEYS.map((field) => field.replace(/([A-Z])/g, ' $1').replace(/^./, (str) => str.toUpperCase())),
    ];
    worksheet.addRow(headerRow);

    const headerCell = worksheet.getRow(1);
    headerCell.eachCell((cell) => {
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'e1e1e1' } };
      cell.border = {
        bottom: { style: 'thin', color: { argb: '000000' } },
        right: { style: 'thin', color: { argb: '000000' } },
      };
    });

    const usersOnPrograms = await this.getUsersOnPrograms(programId);
    usersOnPrograms.forEach((userOnProgram) => {
      const rowData = [
        userOnProgram.firstName,
        userOnProgram.lastName,
        formatCurrency.format(userOnProgram.totalAmountSaved ?? 0),
      ];

      // Mark ticks for completed requirements
      const completedRequirementIds = new Set(userOnProgram.completedRequirementIds ?? []);
      program.Requirement.forEach((requirement) => {
        const completed = completedRequirementIds.has(requirement.id);
        rowData.push(completed ? '✔' : '');
      });

      EXCEL_COLUMN_KEYS.forEach((field) => {
        rowData.push(userOnProgram[field]?.toString() ?? '');
      });

      worksheet.addRow(rowData);
    });

    // Adjust column widths
    worksheet.columns.forEach((column: Partial<ExcelJS.Column>) => {
      if (column?.values) {
        const maxLength = Math.max(
          ...column.values.map((value: ExcelJS.CellValue) => (value ? value.toString().length : 0)),
        );
        column.width = maxLength > 12 ? maxLength + 2 : 12; // Set minimum width to 12 characters
      }
    });

    const excelBuffer = await workbook.xlsx.writeBuffer();

    return Buffer.from(excelBuffer);
  }
}
