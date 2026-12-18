import { describe, expect, it } from 'vitest';
import { loginSchema, passwordSchema, registerSchema, resetSchema } from './schemas';

describe('auth form validation', () => {
  it('mirrors the API password rules', () => {
    expect(passwordSchema.safeParse('short1').success).toBe(false);
    expect(passwordSchema.safeParse('onlyletters').success).toBe(false);
    expect(passwordSchema.safeParse('1234567890').success).toBe(false);
    expect(passwordSchema.safeParse('Correct-horse-9').success).toBe(true);
  });

  it('accepts an empty or international mobile and normalises spaces', () => {
    const base = { fullName: 'Asha Rao', email: 'asha@example.com', password: 'Correct-horse-9' };
    expect(registerSchema.safeParse({ ...base, mobile: '' }).success).toBe(true);
    const ok = registerSchema.safeParse({ ...base, mobile: '+91 98765 43210' });
    expect(ok.success && ok.data.mobile).toBe('+919876543210');
    expect(registerSchema.safeParse({ ...base, mobile: '12345' }).success).toBe(false);
  });

  it('requires matching passwords on reset and a valid email on sign-in', () => {
    const r = resetSchema.safeParse({ password: 'Correct-horse-9', confirm: 'Correct-horse-8' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['confirm']);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
  });
});
