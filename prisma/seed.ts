import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Unit } from "../src/generated/prisma/client";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const SAMPLE_MATERIALS: {
  name: string;
  category: string;
  unit: Unit;
  location: string;
  rate: string;
}[] = [
  {
    name: "Cement",
    category: "Cement & Concrete",
    unit: Unit.BAG,
    location: "Standard",
    rate: "400.00",
  },
  {
    name: "M-Sand",
    category: "Aggregates & Sand",
    unit: Unit.CUM,
    location: "Standard",
    rate: "1500.00",
  },
  {
    name: "Aggregate",
    category: "Aggregates & Sand",
    unit: Unit.CUM,
    location: "Standard",
    rate: "1200.00",
  },
  {
    name: "Steel",
    category: "Steel & Reinforcement",
    unit: Unit.KG,
    location: "Standard",
    rate: "68.00",
  },
  {
    name: "Brick",
    category: "Masonry",
    unit: Unit.NOS,
    location: "Standard",
    rate: "9.00",
  },
];

async function main() {
  const today = new Date();
  const effectiveDate = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  for (const item of SAMPLE_MATERIALS) {
    const material = await prisma.material.upsert({
      where: {
        name_unit: {
          name: item.name,
          unit: item.unit,
        },
      },
      update: {},
      create: {
        name: item.name,
        category: item.category,
        unit: item.unit,
        isActive: true,
      },
    });

    await prisma.materialRate.upsert({
      where: {
        materialId_location_effectiveDate: {
          materialId: material.id,
          location: item.location,
          effectiveDate,
        },
      },
      update: {},
      create: {
        materialId: material.id,
        location: item.location,
        rate: item.rate,
        effectiveDate,
      },
    });
  }

  const count = await prisma.material.count();
  console.log(`Seeded sample materials. Total materials in DB: ${count}`);
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
