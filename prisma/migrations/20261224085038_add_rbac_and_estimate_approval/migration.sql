-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('admin', 'estimator', 'viewer');

-- CreateEnum
CREATE TYPE "estimate_status" AS ENUM ('draft', 'submitted', 'approved', 'rejected');

-- AlterTable
ALTER TABLE "estimate_settings" ADD COLUMN     "review_note" TEXT,
ADD COLUMN     "reviewed_at" TIMESTAMP(3),
ADD COLUMN     "reviewed_by_id" UUID,
ADD COLUMN     "status" "estimate_status" NOT NULL DEFAULT 'draft',
ADD COLUMN     "submitted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" "user_role" NOT NULL DEFAULT 'estimator';

-- CreateIndex
CREATE INDEX "estimate_settings_status_idx" ON "estimate_settings"("status");

-- CreateIndex
CREATE INDEX "estimate_settings_reviewed_by_id_idx" ON "estimate_settings"("reviewed_by_id");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- AddForeignKey
ALTER TABLE "estimate_settings" ADD CONSTRAINT "estimate_settings_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
