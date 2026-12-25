import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }

  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: 10_000,
  });
  return new PrismaClient({ adapter });
}

function getOrCreatePrismaClient(): PrismaClient {
  const cached = globalForPrisma.prisma;

  // In dev mode, rebuild the singleton if Prisma Client was regenerated with new models.
  if (
    cached &&
    process.env.NODE_ENV !== "production" &&
    !("activityNotification" in cached && cached.activityNotification)
  ) {
    cached.$disconnect().catch(() => undefined);
    const fresh = createPrismaClient();
    globalForPrisma.prisma = fresh;
    return fresh;
  }

  if (cached) {
    return cached;
  }

  const client = createPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
  }
  return client;
}

export const prisma = getOrCreatePrismaClient();
