import { z } from "zod";
export const enquiry = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  mobile: z
    .string()
    .max(24)
    .transform((x) =>
      x.replace(/[ ()-]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, ""),
    )
    .pipe(
      z
        .string()
        .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
    ),
  city: z.string().trim().min(1, "Enter your city").max(80),
  service: z.number().int().min(1, "Choose a service").max(3),
  description: z.string().trim().min(1, "Describe what you need").max(1000),
});
export type Input = z.infer<typeof enquiry>;
