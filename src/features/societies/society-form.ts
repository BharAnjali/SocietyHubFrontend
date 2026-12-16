import { z } from 'zod';

export const societySchema = z.object({
  name: z.string().trim().min(2, 'Enter the society name').max(150),
  addressLine1: z.string().trim().min(3, 'Enter the address').max(200),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2, 'Enter the city').max(80),
  state: z.string().trim().min(2, 'Enter the state').max(80),
  pinCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'PIN code is 6 digits'),
  registrationNumber: z.string().trim().max(64).optional(),
  registrationDate: z.string().optional(),
  contactEmail: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional(),
  contactPhone: z.union([z.literal(''), z.string().trim().regex(/^\+?[1-9]\d{9,14}$/, 'Enter a number like +912012345678')]).optional(),
  description: z.string().trim().max(2000).optional(),
  facilities: z.string().optional(),
});
export type SocietyForm = z.infer<typeof societySchema>;

/** Form values → API body: blank optional fields are left out, facilities split on commas. */
export function toSocietyBody(v: SocietyForm) {
  const body: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    if (k === 'facilities') continue;
    if (typeof val === 'string' && val.trim() !== '') body[k] = val.trim();
  }
  body.facilities = (v.facilities ?? '').split(',').map((f) => f.trim()).filter(Boolean);
  return body;
}
