const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const guard = readFileSync(join(__dirname, 'local-test-database.cjs'), 'utf8');
const run = url => runInNewContext(guard, { URL, process: { env: { DATABASE_URL: url } } });

for (const [name, url] of [
  ['missing explicit URL', undefined],
  ['main database', 'postgresql://user:pass@127.0.0.1:5435/campusjob'],
  ['remote database', 'postgresql://user:pass@example.com:5435/campusjob_m04_test'],
  ['alternate schema', 'postgresql://user:pass@localhost:5435/campusjob_m04_test?schema=private'],
  ['connection options', 'postgresql://user:pass@localhost:5435/campusjob_m04_test?options=-csearch_path%3Dpublic'],
  ['unsupported protocol', 'https://localhost/campusjob_test'],
]) test(`rejects ${name}`, () => assert.throws(() => run(url), /explicit local test/));

test('accepts the official isolated test DB', () => run('postgresql://user:pass@127.0.0.1:5435/campusjob_m04_test?schema=public'));
test('accepts the CI test DB', () => run('postgresql://user:pass@localhost:5432/campusjob_test'));
