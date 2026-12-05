// E2E must never inherit the main application database through Nest's .env loader.
const raw = process.env.DATABASE_URL;
let target;
try { target = new URL(raw); } catch { /* Rejected below. */ }
if (!target || !['postgres:', 'postgresql:'].includes(target.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
    !/^\/campusjob(?:_[a-z0-9]+)*_test$/.test(target.pathname) ||
    (target.searchParams.get('schema') || 'public') !== 'public' || target.searchParams.has('options')) {
  throw new Error('E2E requires an explicit local test DATABASE_URL. Use scripts/database-acceptance.ps1 -Action verify-all; never the main campusjob DB.');
}
