-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "viewer_id" UUID;

-- CreateIndex
CREATE INDEX "projects_viewer_id_idx" ON "projects"("viewer_id");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_viewer_id_fkey" FOREIGN KEY ("viewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
