import { PrismaClient } from '@mas/prisma-client';

const BOARD_NAME = 'Pilot Community Discussion';
const THREAD_TITLE = 'Welcome to the Pilot community!';

export const seedDiscussionBoard = async (prisma: PrismaClient) => {
  const creator = await prisma.user.findUnique({
    where: { email: 'admin@test.com' },
    select: { id: true },
  });
  const pilotProgram = await prisma.program.findFirst({
    where: { name: 'Pilot', isTemplate: false },
    select: { id: true },
  });
  const members = await prisma.user.findMany({
    where: {
      email: {
        in: ['basic@test.com', 'avery.johnson@test.com', 'brianna.lee@test.com', 'carlos.mendez@test.com'],
      },
    },
    select: { id: true, email: true },
  });

  if (!creator || !pilotProgram || members.length < 4) {
    console.log('Discussion board seed prerequisites are missing; board not seeded.');
    return;
  }

  let board = await prisma.discussionBoard.findFirst({
    where: { name: BOARD_NAME, createdById: creator.id },
    select: { id: true },
  });

  if (!board) {
    board = await prisma.discussionBoard.create({
      data: {
        name: BOARD_NAME,
        description: 'A place for Pilot participants to share questions, resources, and wins.',
        programId: pilotProgram.id,
        createdById: creator.id,
      },
      select: { id: true },
    });
  }

  await prisma.discussionBoardMember.createMany({
    data: [creator.id, ...members.map(({ id }) => id)].map((userId) => ({
      boardId: board.id,
      userId,
      isAdmin: userId === creator.id,
    })),
    skipDuplicates: true,
  });

  let generalTag = await prisma.discussionTag.findFirst({
    where: { boardId: board.id, name: 'General' },
    select: { id: true },
  });
  if (!generalTag) {
    generalTag = await prisma.discussionTag.create({
      data: { boardId: board.id, name: 'General', color: 'blue' },
      select: { id: true },
    });
  }

  let post = await prisma.discussionPost.findFirst({
    where: { boardId: board.id, title: THREAD_TITLE },
    select: { id: true },
  });

  if (!post) {
    const basicMember = members.find(({ email }) => email === 'basic@test.com');
    if (!basicMember) return;
    post = await prisma.discussionPost.create({
      data: {
        title: THREAD_TITLE,
        body: 'Welcome! Introduce yourself, tell us what you are working toward, or share a question for the group.',
        boardId: board.id,
        authorId: basicMember.id,
      },
      select: { id: true },
    });
  }

  await prisma.discussionPostTag.upsert({
    where: { postId_tagId: { postId: post.id, tagId: generalTag.id } },
    create: { postId: post.id, tagId: generalTag.id },
    update: {},
  });

  const comments = [
    {
      email: 'avery.johnson@test.com',
      body: 'Hi everyone! I am excited to learn from the group and share ideas.',
    },
    {
      email: 'brianna.lee@test.com',
      body: 'Welcome! I am especially interested in hearing what has worked well for others.',
    },
    {
      email: 'carlos.mendez@test.com',
      body: 'Looking forward to connecting here. Feel free to tag me if you have questions.',
    },
  ];

  for (const comment of comments) {
    const author = members.find(({ email }) => email === comment.email);
    if (!author) continue;

    const existingComment = await prisma.discussionComment.findFirst({
      where: { postId: post.id, authorId: author.id, body: comment.body },
      select: { id: true },
    });
    if (!existingComment) {
      await prisma.discussionComment.create({
        data: { postId: post.id, authorId: author.id, body: comment.body },
      });
    }
  }

  console.log('Pilot discussion board ensured with members, a welcome thread, and comments.');
};
