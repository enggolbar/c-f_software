# Hostinger deployment with MySQL

The application runtime uses MySQL 8.x through `mysql2` and Drizzle's MySQL dialect. The authoritative schema is `src/db/schema.ts`; the checked-in initial migration is `src/db/migrations/mysql/0000_*.sql`. The old hand-written SQL in `database/migrations/` is a historical design draft and must not be used to initialize the active app.

## Hostinger hPanel setup

1. Create a MySQL database and database user in hPanel. Grant that user privileges on this database, including the DDL privileges needed to apply migrations.
2. Configure the Node.js app environment with the following values. Hostinger's local Node.js-to-MySQL setup uses `127.0.0.1` as the host.

```env
NODE_ENV=production
SQL_HOST=127.0.0.1
SQL_PORT=3306
SQL_DB_NAME=your_database_name
SQL_USER=your_database_user
SQL_PASSWORD=your_database_password
SQL_POOL_SIZE=5
SQL_SSL=false
```

Also set the app's existing authentication secrets and `APP_URL` in the Hostinger environment. Do not commit real credentials to `.env` or source control.

## Deploy and migrate

Run these commands from the project directory after installing dependencies:

```sh
npm ci
npm run db:migrate
npm run build
npm start
```

`npm run db:migrate` creates the Drizzle migration journal and applies pending MySQL migrations. Run it once per deployment before starting new app instances. When the schema changes, edit `src/db/schema.ts`, generate a forward migration with `npm run db:generate`, review the SQL, commit it, then deploy and run `npm run db:migrate`.

## Database details

- Tables use InnoDB, `utf8mb4`, integer auto-increment IDs, decimal money columns, JSON columns, and tenant-scoped indexes/foreign keys.
- The production seeder creates global subscription plans, permissions, and roles only. It does not create sample companies or business transactions.
- Configure automated backups in Hostinger or an external backup provider. Restore a backup into a separate database before using it for recovery; the in-app Backup & Restore menu does not currently run database backups.
- Keep MySQL network access limited to the application host. Use a least-privilege database account and a strong, unique password.

## Deployment verification still required

The migration is generated from the current Drizzle schema, and the API compiles against the MySQL dialect. This workspace does not have credentials for the destination Hostinger database, so run the migration on a fresh Hostinger database and verify bootstrap/login, a shipment create/update, invoice/payment posting, and a report before importing live data. Keep production records out of the app until that check succeeds.
