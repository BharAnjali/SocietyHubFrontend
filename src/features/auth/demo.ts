/**
 * One-click demo sign-in for the public deployment. Shown only when the build
 * has VITE_DEMO_PASSWORD (set in Vercel). On the server the demo domains are
 * listed in DEMO_SHARED_EMAILS (visitors can use the app but not change
 * accounts, roles, members, settings or delete anything) or DEMO_READONLY_EMAILS
 * (look only), so publishing this password cannot break the demo.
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
