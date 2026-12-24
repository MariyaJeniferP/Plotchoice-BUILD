-- CreateEnum
CREATE TYPE "unit" AS ENUM ('Nos', 'Sq.ft', 'Sq.m', 'Cum', 'Kg', 'Tonne', 'Bag', 'Day', 'L.S.');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "project_name" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "building_type" TEXT NOT NULL,
    "built_up_area" DECIMAL(12,2) NOT NULL,
    "floors" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boq_items" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "material_id" UUID,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "specification" TEXT,
    "unit" "unit" NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit_rate" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "boq_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit" "unit" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_rates" (
    "id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "location" TEXT NOT NULL DEFAULT 'Standard',
    "rate" DECIMAL(14,2) NOT NULL,
    "effective_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "material_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_settings" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "overhead_percentage" DECIMAL(5,2) NOT NULL DEFAULT 5.00,
    "profit_percentage" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
    "tax_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "estimate_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "projects_user_id_idx" ON "projects"("user_id");

-- CreateIndex
CREATE INDEX "projects_created_at_idx" ON "projects"("created_at" DESC);

-- CreateIndex
CREATE INDEX "boq_items_project_id_idx" ON "boq_items"("project_id");

-- CreateIndex
CREATE INDEX "boq_items_material_id_idx" ON "boq_items"("material_id");

-- CreateIndex
CREATE INDEX "boq_items_category_idx" ON "boq_items"("category");

-- CreateIndex
CREATE INDEX "materials_category_idx" ON "materials"("category");

-- CreateIndex
CREATE INDEX "materials_is_active_idx" ON "materials"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "materials_name_unit_key" ON "materials"("name", "unit");

-- CreateIndex
CREATE INDEX "material_rates_material_id_location_effective_date_idx" ON "material_rates"("material_id", "location", "effective_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "material_rates_material_id_location_effective_date_key" ON "material_rates"("material_id", "location", "effective_date");

-- CreateIndex
CREATE UNIQUE INDEX "estimate_settings_project_id_key" ON "estimate_settings"("project_id");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_items" ADD CONSTRAINT "boq_items_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_items" ADD CONSTRAINT "boq_items_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_rates" ADD CONSTRAINT "material_rates_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_settings" ADD CONSTRAINT "estimate_settings_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "projects" ADD CONSTRAINT "projects_built_up_area_check" CHECK ("built_up_area" > 0);
ALTER TABLE "projects" ADD CONSTRAINT "projects_floors_check" CHECK ("floors" >= 1);

-- AddCheckConstraint
ALTER TABLE "boq_items" ADD CONSTRAINT "boq_items_quantity_check" CHECK ("quantity" >= 0);
ALTER TABLE "boq_items" ADD CONSTRAINT "boq_items_unit_rate_check" CHECK ("unit_rate" >= 0);
ALTER TABLE "boq_items" ADD CONSTRAINT "boq_items_amount_check" CHECK ("amount" >= 0);
ALTER TABLE "boq_items" ADD CONSTRAINT "boq_items_amount_calc_check" CHECK ("amount" = ROUND("quantity" * "unit_rate", 2));

-- AddCheckConstraint
ALTER TABLE "material_rates" ADD CONSTRAINT "material_rates_rate_check" CHECK ("rate" >= 0);

-- AddCheckConstraint
ALTER TABLE "estimate_settings" ADD CONSTRAINT "estimate_settings_overhead_percentage_check" CHECK ("overhead_percentage" >= 0 AND "overhead_percentage" <= 100);
ALTER TABLE "estimate_settings" ADD CONSTRAINT "estimate_settings_profit_percentage_check" CHECK ("profit_percentage" >= 0 AND "profit_percentage" <= 100);
ALTER TABLE "estimate_settings" ADD CONSTRAINT "estimate_settings_tax_percentage_check" CHECK ("tax_percentage" >= 0 AND "tax_percentage" <= 100);
