import { z } from "zod";

/** What the admin script accepts as an admin email, in the form the allowlist stores it. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));
