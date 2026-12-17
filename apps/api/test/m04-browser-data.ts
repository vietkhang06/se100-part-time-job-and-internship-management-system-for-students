// Shared identifiers only. Importing this module must never seed or connect to a database.
const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const browserIds = {
  student: id(1), hr: id(2), company: id(3), branch: id(4), cv: id(6),
};
export const browserJobs = Array.from({ length: 6 }, (_, index) => ({
  id: id(index + 5),
  title: index === 0 ? 'M04 Browser Test Job' : `M04 Browser Quota Job ${index + 1}`,
}));
export const browserEmails = {
  student: 'm04-browser-student@example.test',
  hr: 'm04-browser-hr@example.test',
  admin: 'uat-admin@example.test',
};
