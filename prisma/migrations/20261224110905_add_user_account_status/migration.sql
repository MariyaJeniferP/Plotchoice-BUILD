-- CreateEnum
CREATE TYPE "account_status" AS ENUM ('pending', 'active', 'rejected');

-- AlterTable: preserve all existing users as ACTIVE with their current roles unchanged,
-- while allowing NULL role for future self-registered PENDING users.
ALTER TABLE "users"
  ADD COLUMN "status" "account_status" NOT NULL DEFAULT 'active',
  ALTER COLUMN "role" DROP NOT NULL,
  ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "users"
  ALTER COLUMN "status" SET DEFAULT 'pending';

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");
