import { PrismaService } from '@mas/backend-prisma';
import { ParticipantCheckinView, ParticipantTrackerView } from '@mas/models';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SaveCheckinDto, WorkshopAttendanceDto } from './dto/tracker.dto';

const CHECKIN_SELECT = {
  id: true,
  month: true,
  date: true,
  note: true,
  createdBy: { select: { firstName: true, lastName: true } },
} as const;

type CheckinRow = {
  id: string;
  month: number;
  date: Date;
  note: string;
  createdBy: { firstName: string; lastName: string } | null;
};

const toCheckin = (row: CheckinRow): ParticipantCheckinView => ({
  id: row.id,
  month: row.month,
  date: row.date.toISOString(),
  note: row.note,
  createdBy: row.createdBy ? `${row.createdBy.firstName} ${row.createdBy.lastName}`.trim() : null,
});

@Injectable()
export class ParticipantTrackerService {
  constructor(private readonly prisma: PrismaService) {}

  async get(programId: string, userId: string): Promise<ParticipantTrackerView> {
    const [program, attendance, checkins] = await Promise.all([
      this.enrolledProgram(programId, userId),
      this.prisma.workshopAttendance.findMany({
        where: { programId, userId },
        select: { workshop: true, attendedAt: true },
      }),
      this.prisma.participantCheckin.findMany({
        where: { programId, userId },
        select: CHECKIN_SELECT,
        orderBy: [{ month: 'asc' }, { date: 'asc' }],
      }),
    ]);
    const attended = new Map(attendance.map(({ workshop, attendedAt }) => [workshop, attendedAt.toISOString()]));
    return {
      workshops: program.workshops.map((name) => ({ name, attendedAt: attended.get(name) ?? null })),
      checkins: checkins.map(toCheckin),
    };
  }

  async setAttendance(programId: string, userId: string, { workshop, attended }: WorkshopAttendanceDto) {
    const program = await this.enrolledProgram(programId, userId);
    if (!program.workshops.includes(workshop)) {
      throw new BadRequestException(['This workshop is not part of the program.']);
    }
    if (attended) {
      await this.prisma.workshopAttendance.upsert({
        where: { programId_userId_workshop: { programId, userId, workshop } },
        create: { programId, userId, workshop },
        update: {},
      });
    } else {
      await this.prisma.workshopAttendance.deleteMany({ where: { programId, userId, workshop } });
    }
    return this.get(programId, userId);
  }

  async addCheckin(programId: string, userId: string, staffId: string, body: SaveCheckinDto) {
    await this.enrolledProgram(programId, userId);
    const checkin = await this.prisma.participantCheckin.create({
      data: {
        programId,
        userId,
        month: body.month,
        date: new Date(body.date),
        note: body.note.trim(),
        createdById: staffId,
      },
      select: CHECKIN_SELECT,
    });
    return toCheckin(checkin);
  }

  async updateCheckin(programId: string, userId: string, checkinId: string, body: SaveCheckinDto) {
    await this.findCheckin(programId, userId, checkinId);
    const checkin = await this.prisma.participantCheckin.update({
      where: { id: checkinId },
      data: { month: body.month, date: new Date(body.date), note: body.note.trim() },
      select: CHECKIN_SELECT,
    });
    return toCheckin(checkin);
  }

  async removeCheckin(programId: string, userId: string, checkinId: string) {
    await this.findCheckin(programId, userId, checkinId);
    await this.prisma.participantCheckin.delete({ where: { id: checkinId } });
  }

  private async enrolledProgram(programId: string, userId: string) {
    const enrollment = await this.prisma.usersOnPrograms.findUnique({
      where: { userId_programId: { userId, programId } },
      select: { program: { select: { workshops: true } } },
    });
    if (!enrollment) throw new BadRequestException(['This participant is not in the program.']);
    return enrollment.program;
  }

  private async findCheckin(programId: string, userId: string, checkinId: string) {
    const checkin = await this.prisma.participantCheckin.findFirst({
      where: { id: checkinId, programId, userId },
      select: { id: true },
    });
    if (!checkin) throw new NotFoundException(['This check-in no longer exists.']);
  }
}
