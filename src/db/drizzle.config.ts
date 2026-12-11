import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST || '127.0.0.1';
const sqlDbName = process.env.SQL_DB_NAME || 'anz_cf_erp';
const user = process.env.SQL_USER || 'root';
const password = process.env.SQL_PASSWORD || '';
const port = Number(process.env.SQL_PORT || 3306);

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations/mysql',
  dialect: 'mysql',
  dbCredentials: {
    host: sqlHost,
    port,
    user,
    password,
    database: sqlDbName,
    ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
  },
  verbose: true,
});
