import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@mas/prisma-client';
import {
  seedAlliesIntoProgram,
  seedBlogs,
  seedCheckpointNames,
  seedCohorts,
  seedContentsOnCategories,
  seedDescription,
  seedDiscussionBoard,
  seedDiscussionTags,
  seedEducationalCategory,
  seedEducationalContent,
  seedFirstPartners,
  seedFirstProgram,
  seedFirstRequirements,
  seedIntroduction,
  seedLearnings,
  seedNotificationConfig,
  seedPeerEvaluationGuide,
  seedPilotProgress,
  seedSampleParticipants,
  seedStories,
  seedUpcomingProgram,
  seedUserCheckpoints,
  seedUserGuide,
  seedUserIntoProgram,
  seedUsers,
  seedWhatWeAre,
} from './data';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) {
  throw new Error('DATABASE_URL is required to seed PostgreSQL');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  // Initial seeds
  console.log('----- Starting to seed initial data -----');
  await seedUsers(prisma);
  await seedEducationalCategory(prisma);
  await seedEducationalContent(prisma);
  await seedContentsOnCategories(prisma);
  await seedCohorts(prisma);
  await seedStories(prisma);
  await seedLearnings(prisma);
  await seedBlogs(prisma);
  await seedDescription(prisma);
  await seedIntroduction(prisma);
  await seedUserGuide(prisma);
  await seedDiscussionTags(prisma);
  await seedPeerEvaluationGuide(prisma);
  await seedFirstPartners(prisma);
  await seedFirstProgram(prisma);
  await seedNotificationConfig(prisma);
  await seedFirstRequirements(prisma);
  await seedUserIntoProgram(prisma);
  await seedAlliesIntoProgram(prisma);
  await seedCheckpointNames(prisma);
  await seedUserCheckpoints(prisma);
  await seedSampleParticipants(prisma);
  await seedPilotProgress(prisma);
  await seedWhatWeAre(prisma);
  await seedUpcomingProgram(prisma);
  await seedDiscussionBoard(prisma);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
