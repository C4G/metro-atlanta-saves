import { PrismaService } from '@mas/backend-prisma';
import { DiscussionBoardService } from './discussion-board.service';

describe('DiscussionBoardService board access', () => {
  const boardId = 'board-1';
  const staffId = 'staff-1';
  let service: DiscussionBoardService;
  let prisma: {
    discussionBoard: { findMany: jest.Mock; findUnique: jest.Mock };
    discussionBoardMember: { findUnique: jest.Mock };
    user: { findUnique: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      discussionBoard: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({ createdById: 'creator-1' }),
      },
      discussionBoardMember: { findUnique: jest.fn().mockResolvedValue(null) },
      user: { findUnique: jest.fn().mockResolvedValue({ role: 'Participant' }) },
    };
    service = new DiscussionBoardService(prisma as unknown as PrismaService);
  });

  it.each(['Administrator', 'Partner_Staff'])(
    '%s receives every board from the default directory query',
    async (role) => {
      prisma.user.findUnique.mockResolvedValue({ role });

      await service.getUserBoards(staffId);

      expect(prisma.discussionBoard.findMany).toHaveBeenCalledWith(
        expect.not.objectContaining({ where: expect.anything() }),
      );
    },
  );

  it('scopes the default directory query to boards created by or joined by regular users', async () => {
    await service.getUserBoards('member-1');

    expect(prisma.discussionBoard.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ createdById: 'member-1' }, { members: { some: { userId: 'member-1' } } }],
        },
      }),
    );
  });

  it.each(['Administrator', 'Partner_Staff'])('%s can access a board without membership', async (role) => {
    prisma.user.findUnique.mockResolvedValue({ role });

    await expect(service.canAccessBoard(staffId, boardId)).resolves.toBe(true);
    expect(prisma.discussionBoardMember.findUnique).not.toHaveBeenCalled();
  });

  it.each(['Administrator', 'Partner_Staff'])('%s can manage a board without membership', async (role) => {
    prisma.user.findUnique.mockResolvedValue({ role });

    await expect(service.canManageBoard(staffId, boardId)).resolves.toBe(true);
    expect(prisma.discussionBoardMember.findUnique).not.toHaveBeenCalled();
  });

  it('allows a member to access but not manage a board', async () => {
    prisma.discussionBoardMember.findUnique.mockResolvedValueOnce({ id: 'membership-1' }).mockResolvedValueOnce({
      isAdmin: false,
    });

    await expect(service.canAccessBoard('member-1', boardId)).resolves.toBe(true);
    await expect(service.canManageBoard('member-1', boardId)).resolves.toBe(false);
  });

  it('denies access and management to a non-member who is not the creator', async () => {
    await expect(service.canAccessBoard('outsider-1', boardId)).resolves.toBe(false);
    await expect(service.canManageBoard('outsider-1', boardId)).resolves.toBe(false);
  });
});
