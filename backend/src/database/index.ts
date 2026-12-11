// Central backend gateway for the shared MySQL/Drizzle runtime and business schema.
export { db, pool, createPool } from '../../../src/db/index.ts';
export { insertAndFetch, updateAndFetch, deleteAndFetch, isUniqueViolation } from '../../../src/db/mysql-helpers.ts';
export * from '../../../src/db/schema.ts';
export { ensureSeeded } from '../../../src/db/seed.ts';
