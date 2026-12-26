import { z } from "zod";

export const createSubmissionSchema = z.object({
  problemSlug: z.string().min(1, "Problem slug is required"),
  code: z
    .string()
    .min(1, "Code cannot be empty")
    .max(65536, "Code exceeds 65536 character limit"),
  language: z.enum(["cpp"]),
  mode: z.enum(["run", "submit"]),
});

export type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;
