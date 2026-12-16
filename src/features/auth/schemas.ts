import { z } from 'zod';

/** Mirrors the API rules so most mistakes are caught before a round trip. */
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters')
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/\d/, 'Include a digit');

export const emailSchema = z.string().trim().min(1, 'Enter your email').email('Enter a valid email address');

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  email: emailSchema,
  mobile: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => v === '' || /^\+?[1-9]\d{9,14}$/.test(v), 'Enter a mobile number like +919876543210')
    .optional(),
  password: passwordSchema,
});

export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The passwords don’t match' });
