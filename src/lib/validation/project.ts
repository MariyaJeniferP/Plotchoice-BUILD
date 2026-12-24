import { z } from "zod";

export const BUILDING_TYPES = [
  "Residential",
  "Commercial",
  "Villa",
  "Apartment",
  "Industrial",
  "Institutional",
  "Renovation",
  "Other",
] as const;

export const projectIdSchema = z.string().uuid("Invalid project ID.");

export const projectSchema = z.object({
  projectName: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(150, "Project name must be 150 characters or fewer."),
  customerName: z
    .string()
    .trim()
    .min(2, "Customer name must be at least 2 characters.")
    .max(120, "Customer name must be 120 characters or fewer."),
  location: z
    .string()
    .trim()
    .min(2, "Location must be at least 2 characters.")
    .max(150, "Location must be 150 characters or fewer."),
  buildingType: z
    .string()
    .trim()
    .min(2, "Building type is required.")
    .max(80, "Building type must be 80 characters or fewer."),
  builtUpArea: z.coerce
    .number({ message: "Built-up area must be a valid number." })
    .finite("Built-up area must be a valid number.")
    .positive("Built-up area must be greater than 0.")
    .max(9_999_999_999.99, "Built-up area is too large.")
    .refine(
      (val) => Math.round(val * 100) === val * 100 || Number(val.toFixed(2)) === val,
      "Built-up area can have at most 2 decimal places."
    ),
  floors: z.coerce
    .number({ message: "Number of floors must be a valid whole number." })
    .int("Number of floors must be a whole number.")
    .min(1, "Number of floors must be at least 1.")
    .max(200, "Number of floors must be 200 or fewer."),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes must be 2000 characters or fewer.")
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export type ProjectInput = z.input<typeof projectSchema>;
export type ProjectParsed = z.output<typeof projectSchema>;

export const assignProjectSchema = z.object({
  estimatorId: z.string().uuid("Please select a valid Estimator."),
});

export type AssignProjectInput = z.infer<typeof assignProjectSchema>;

export const assignViewerSchema = z.object({
  viewerId: z
    .string()
    .uuid("Please select a valid Client (Viewer).")
    .nullable()
    .or(z.literal("").transform(() => null)),
});

export type AssignViewerInput = z.infer<typeof assignViewerSchema>;
