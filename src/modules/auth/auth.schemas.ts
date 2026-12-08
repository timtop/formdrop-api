import { z } from 'zod';

const email = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'A valid email is required' }));

const newPassword = z
  .string({ error: 'Password is required' })
  .min(8, { error: 'Password must be at least 8 characters' })
  .max(200, { error: 'Password must be at most 200 characters' });

const name = z
  .string()
  .trim()
  .max(100, { error: 'Name must be at most 100 characters' })
  .transform((v) => v || null);

export const registerSchema = z.object({ email, password: newPassword, name: name.optional() });

export const loginSchema = z.object({
  email: z.string({ error: 'Email is required' }).trim(),
  password: z.string({ error: 'Password is required' }),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string({ error: 'Reset token is required' }).min(1, { error: 'Reset token is required' }),
  password: newPassword,
});

export const updateProfileSchema = z.object({ name });

export const changePasswordSchema = z.object({
  currentPassword: z.string({ error: 'Current password is required' }),
  newPassword,
});
