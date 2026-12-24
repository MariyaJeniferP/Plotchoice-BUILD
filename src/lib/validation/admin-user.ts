import { z } from "zod";
import { Role } from "@/generated/prisma/enums";

export const adminUserIdSchema = z.string().uuid("Invalid user ID.");

export const updateUserRoleSchema = z.object({
  role: z.enum([Role.ADMIN, Role.ESTIMATOR, Role.VIEWER], {
    message: "Role must be ADMIN, ESTIMATOR, or VIEWER.",
  }),
});

export const approveUserSchema = z.object({
  role: z.enum([Role.ESTIMATOR, Role.VIEWER], {
    message: "Pending registrations can only be approved as ESTIMATOR or VIEWER.",
  }),
});

export const createAdminUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(255, "Email address is too long."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer.")
    .regex(/[A-Za-z]/, "Password must include at least one letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
  role: z.enum([Role.ADMIN, Role.ESTIMATOR, Role.VIEWER], {
    message: "Role must be ADMIN, ESTIMATOR, or VIEWER.",
  }),
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type ApproveUserInput = z.infer<typeof approveUserSchema>;
export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;
