import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm.config';

// Usado por la CLI de TypeORM (migration:run / migration:revert).
export default new DataSource({
  ...buildTypeOrmOptions({
    DATABASE_URL: process.env.DATABASE_URL ?? '',
    DATABASE_SSL: process.env.DATABASE_SSL,
  }),
  migrationsRun: false,
});
