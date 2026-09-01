import * as fs from 'fs';
import * as path from 'path';
import { pool } from './pool';

async function migrate() {
  const sqlPath = path.join(__dirname, '..', '..', 'sql', 'init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf-8');
  // eslint-disable-next-line no-console
  console.log('[migrate] applying sql/init.sql ...');
  await pool.query(sql);
  // eslint-disable-next-line no-console
  console.log('[migrate] done.');
  await pool.end();
}

migrate().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[migrate] failed', err);
  process.exit(1);
});
