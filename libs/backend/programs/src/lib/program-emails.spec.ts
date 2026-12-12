jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));

import { BadRequestException } from '@nestjs/common';
import { coordinatorMailto, personalize } from '@mas/models';
import { ProgramEmailsService } from './program-emails.service';

const sender = { id: 'staff-1', email: 'dana@partner.org', firstName: 'Dana', lastName: 'Reyes' };

const setup = (enrolled: { userId: string; user: { email: string; firstName: string } }[]) => {
  const prisma = {
    usersOnPrograms: { findMany: jest.fn().mockResolvedValue(enrolled) },
    program: { findUnique: jest.fn().mockResolvedValue({ name: 'Fall savers', partnerId: 'partner-1' }) },
    programEmail: {
      create: jest.fn().mockResolvedValue({ id: 'email-1', createdAt: new Date('2026-11-20T15:00:00Z') }),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const mail = { sendProgramEmail: jest.fn().mockResolvedValue(undefined) };
  return { prisma, mail, service: new ProgramEmailsService(prisma as never, mail as never) };
};

describe('program email helpers', () => {
  it('fills in each first name', () => {
    expect(personalize('Hi [First name], see you [first name]', 'Maya')).toBe('Hi Maya, see you Maya');
    expect(personalize('Hi [First name],', ' ')).toBe('Hi there,');
  });

  it('builds a coordinator mailto with the subject and greeting', () => {
    const link = coordinatorMailto([{ email: 'dana@partner.org', firstName: 'Dana' }], 'Fall savers', 'Maya Lopez');
    expect(link.startsWith('mailto:dana@partner.org?subject=')).toBe(true);
    expect(decodeURIComponent(link)).toContain('Fall savers: question from Maya Lopez');
    expect(decodeURIComponent(link)).toContain('Hi Dana,');
  });
});

describe('ProgramEmailsService', () => {
  it('sends each person their own email, copies the sender and saves the history', async () => {
    const { service, mail, prisma } = setup([
      { userId: 'u1', user: { email: 'maya@example.com', firstName: 'Maya' } },
      { userId: 'u2', user: { email: 'jo@example.com', firstName: 'Jo' } },
    ]);
    const result = await service.send('program-1', sender, {
      subject: 'Receipts for [First name]',
      body: 'Hi [First name],\n\nReceipts are due Sunday.',
      userIds: ['u1', 'u2', 'u1'],
      groupLabel: 'Everyone',
    });
    expect(mail.sendProgramEmail).toHaveBeenCalledTimes(3);
    expect(mail.sendProgramEmail).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        to: 'maya@example.com',
        replyTo: 'dana@partner.org',
        subject: 'Receipts for Maya',
        body: 'Hi Maya,\n\nReceipts are due Sunday.',
      }),
    );
    expect(mail.sendProgramEmail).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ to: 'dana@partner.org', subject: 'Copy: Receipts for [First name]' }),
    );
    expect(prisma.programEmail.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sentCount: 2,
          recipients: { create: [{ userId: 'u1' }, { userId: 'u2' }] },
        }),
      }),
    );
    expect(result).toMatchObject({ sentCount: 2, senderName: 'Dana Reyes', groupLabel: 'Everyone' });
  });

  it('keeps going when one address fails', async () => {
    const { service, mail } = setup([
      { userId: 'u1', user: { email: 'bad@example.com', firstName: 'Bad' } },
      { userId: 'u2', user: { email: 'jo@example.com', firstName: 'Jo' } },
    ]);
    mail.sendProgramEmail.mockRejectedValueOnce(new Error('rejected'));
    const result = await service.send('program-1', sender, {
      subject: 'Hello',
      body: 'Hi',
      userIds: ['u1', 'u2'],
      groupLabel: 'Active',
    });
    expect(result.sentCount).toBe(1);
  });

  it('refuses people who are not in the program', async () => {
    const { service, mail } = setup([{ userId: 'u1', user: { email: 'maya@example.com', firstName: 'Maya' } }]);
    await expect(
      service.send('program-1', sender, {
        subject: 'Hi',
        body: 'Hi',
        userIds: ['u1', 'stranger'],
        groupLabel: 'Everyone',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mail.sendProgramEmail).not.toHaveBeenCalled();
  });

  it('lists the partner staff as coordinators', async () => {
    const { service, prisma } = setup([]);
    await service.coordinators('program-1');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { partnerId: 'partner-1', role: 'Partner_Staff' } }),
    );
  });
});
