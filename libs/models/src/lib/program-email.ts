export const FIRST_NAME_TOKEN = '[First name]';

export type ProgramEmailView = {
  id: string;
  createdAt: string;
  subject: string;
  body: string;
  groupLabel: string;
  recipientCount: number;
  sentCount: number;
  senderName: string | null;
};

export type SendProgramEmail = {
  subject: string;
  body: string;
  userIds: string[];
  groupLabel: string;
};

export type ProgramCoordinator = { id: string; firstName: string; lastName: string; email: string };

export const personalize = (text: string, firstName: string) =>
  text.replace(/\[first name\]/gi, firstName.trim() || 'there');

export const coordinatorMailto = (
  coordinators: Pick<ProgramCoordinator, 'email' | 'firstName'>[],
  programName: string,
  participantName: string,
) => {
  const to = coordinators.map(({ email }) => email).join(',');
  const greeting = coordinators.length === 1 ? `Hi ${coordinators[0].firstName},` : 'Hi,';
  const subject = `${programName}: question from ${participantName}`;
  const body = `${greeting}\n\n\n\n${participantName}`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

export const participantMailto = (email: string, firstName: string, programName: string, senderName: string) => {
  const subject = `${programName}`;
  const body = `Hi ${firstName},\n\n\n\n${senderName}`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};
