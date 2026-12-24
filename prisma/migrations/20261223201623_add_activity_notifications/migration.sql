-- CreateEnum
CREATE TYPE "activity_type" AS ENUM ('project_created', 'project_updated', 'boq_added', 'boq_updated', 'boq_deleted', 'estimate_updated');

-- CreateTable
CREATE TABLE "activity_notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "project_id" UUID,
    "type" "activity_type" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_notifications_user_id_created_at_idx" ON "activity_notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "activity_notifications_user_id_is_read_idx" ON "activity_notifications"("user_id", "is_read");

-- AddForeignKey
ALTER TABLE "activity_notifications" ADD CONSTRAINT "activity_notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_notifications" ADD CONSTRAINT "activity_notifications_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
