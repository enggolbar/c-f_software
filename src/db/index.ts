import { drizzle } from 'drizzle-orm/mysql2';
import mysql, { type Pool } from 'mysql2/promise';
import * as schema from './schema.ts';

declare global {
  var _mysqlPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._mysqlPool) {
    const required = ['SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'] as const;
    const missing = required.filter((key) => !process.env[key]);
    if (missing.length) throw new Error(`Missing required MySQL configuration: ${missing.join(', ')}`);
    global._mysqlPool = mysql.createPool({
      host: process.env.SQL_HOST,
      port: Number(process.env.SQL_PORT || 3306),
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      connectionLimit: Number(process.env.SQL_POOL_SIZE || 10),
      connectTimeout: 15000,
      charset: 'utf8mb4',
      timezone: 'Z',
      ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
      enableKeepAlive: true,
    });
  }
  return global._mysqlPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema, mode: 'default' });
export { pool };
export { insertAndFetch, updateAndFetch, deleteAndFetch, isUniqueViolation } from './mysql-helpers.ts';
