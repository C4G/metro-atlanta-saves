import { MailService } from '@mas/backend-mail';
import { PrismaService } from '@mas/backend-prisma';
import { personalize, ProgramCoordinator, ProgramEmailView, UserFull } from '@mas/models';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { SendProgramEmailDto } from './dto/send-program-email.dto';

@Injectable()
export class ProgramEmailsService {
  private readonly logger = new Logger(ProgramEmailsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async coordinators(programId: string): Promise<ProgramCoordinator[]> {
    const program = await this.prisma.program.findUnique({ where: { id: programId }, select: { partnerId: true } });
    if (!program) throw new BadRequestException(['This program no longer exists.']);
    return this.prisma.user.findMany({
      where: { partnerId: program.partnerId, role: 'Partner_Staff' },
      select: { id: true, firstName: true, lastName: true, email: true },
      orderBy: { firstName: 'asc' },
    });
  }

  async list(programId: string): Promise<ProgramEmailView[]> {
    const emails = await this.prisma.programEmail.findMany({
      where: { programId },
      select: {
        id: true,
        createdAt: true,
        subject: true,
        body: true,
        groupLabel: true,
        sentCount: true,
        _count: { select: { recipients: true } },
        sender: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return emails.map(({ sender, createdAt, _count, ...email }) => ({
      ...email,
      createdAt: createdAt.toISOString(),
      recipientCount: _count.recipients,
      senderName: sender ? `${sender.firstName} ${sender.lastName}`.trim() : null,
    }));
  }

  async send(
    programId: string,
    sender: Pick<UserFull, 'id' | 'email' | 'firstName' | 'lastName'>,
    body: SendProgramEmailDto,
  ) {
    const ids = [...new Set(body.userIds)];
    const enrolled = await this.prisma.usersOnPrograms.findMany({
      where: { programId, userId: { in: ids } },
      select: { userId: true, user: { select: { email: true, firstName: true } } },
    });
    if (enrolled.length !== ids.length) {
      throw new BadRequestException(['Some of these people are not in the program.']);
    }
    const program = await this.prisma.program.findUnique({ where: { id: programId }, select: { name: true } });
    const senderName = `${sender.firstName} ${sender.lastName}`.trim();
    let sentCount = 0;
    for (const { user } of enrolled) {
      try {
        await this.mail.sendProgramEmail({
          to: user.email,
          replyTo: sender.email,
          subject: personalize(body.subject, user.firstName),
          body: personalize(body.body, user.firstName),
          programName: program?.name ?? '',
          senderName,
        });
        sentCount += 1;
      } catch (error) {
        this.logger.warn(`Program email to ${user.email} failed: ${String(error)}`);
      }
    }
    try {
      await this.mail.sendProgramEmail({
        to: sender.email,
        replyTo: sender.email,
        subject: `Copy: ${body.subject}`,
        body: `You sent this to ${sentCount} of ${enrolled.length} ${enrolled.length === 1 ? 'person' : 'people'} (${body.groupLabel}) in ${program?.name ?? 'the program'}.\n\n${body.body}`,
        programName: program?.name ?? '',
        senderName,
      });
    } catch (error) {
      this.logger.warn(`Program email copy to ${sender.email} failed: ${String(error)}`);
    }
    const email = await this.prisma.programEmail.create({
      data: {
        programId,
        senderId: sender.id,
        subject: body.subject,
        body: body.body,
        groupLabel: body.groupLabel,
        sentCount,
        recipients: { create: ids.map((userId) => ({ userId })) },
      },
      select: { id: true, createdAt: true },
    });
    return {
      id: email.id,
      createdAt: email.createdAt.toISOString(),
      subject: body.subject,
      body: body.body,
      groupLabel: body.groupLabel,
      recipientCount: ids.length,
      sentCount,
      senderName,
    } satisfies ProgramEmailView;
  }
}
