const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const guard = readFileSync(join(__dirname, 'm04-test-database.cjs'), 'utf8');
const run = url => {
  const process = { env: { M04_TEST_DATABASE_URL: url } };
  runInNewContext(guard, { URL, process });
  return process.env;
};

for (const path of ['campusjob_m04_test', 'campusjob_m04_clean_20261205_test']) {
  test(`accepts isolated ${path} and sets the effective client URL`, () => {
    const url = `postgresql://user:pass@127.0.0.1:5435/${path}?schema=public`;
    assert.equal(run(url).DATABASE_URL, url);
    assert.equal(run(url).NODE_ENV, 'test');
  });
}
for (const [name, url] of [
  ['missing URL', undefined],
  ['main DB', 'postgresql://user:pass@localhost:5435/campusjob'],
  ['unrelated test DB', 'postgresql://user:pass@localhost:5435/campusjob_other_test'],
  ['remote host', 'postgresql://user:pass@example.com/campusjob_m04_test'],
  ['private schema', 'postgresql://user:pass@localhost/campusjob_m04_test?schema=private'],
  ['options', 'postgresql://user:pass@localhost/campusjob_m04_test?options=-csearch_path%3Dpublic'],
  ['wrong protocol', 'https://localhost/campusjob_m04_test'],
  ['missing test suffix', 'postgresql://user:pass@localhost/campusjob_m04_clean'],
]) test(`rejects ${name}`, () => assert.throws(() => run(url), /explicit|require/i));
