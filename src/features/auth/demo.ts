/**
 * One-click demo sign-in for the public deployment. Shown only when the build
 * has VITE_DEMO_PASSWORD (set in Vercel). The demo accounts are read-only on
 * the server (DEMO_READONLY_EMAILS covers their whole domains), so publishing
 * this password lets visitors look around without being able to change data.
 */
export const DEMO_ACCOUNTS = [
  { role: 'Resident', who: 'Sanjay Gupta, owner of A-204', email: 'owner@greenvalley.demo' },
  { role: 'Secretary', who: 'Priya Nair, runs the office', email: 'secretary@greenvalley.demo' },
  { role: 'Treasurer', who: 'Amit Verma, billing and expenses', email: 'treasurer@greenvalley.demo' },
  { role: 'Security guard', who: 'Ramesh Yadav, at the gate', email: 'guard@greenvalley.demo' },
  { role: 'President', who: 'Rahul Sharma, full access', email: 'president@greenvalley.demo' },
] as const;

export const demoPassword = (): string | undefined => {
  const p = import.meta.env.VITE_DEMO_PASSWORD as string | undefined;
  return p && p.length >= 10 ? p : undefined;
};
