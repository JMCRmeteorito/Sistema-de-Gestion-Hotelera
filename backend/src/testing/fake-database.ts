import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FakeRepository } from './fake.repository';

type EntityClass<T = object> = new () => T;

/** FakeRepository + las dos operaciones extra que usan los servicios con transacciones. */
export class FakeDbRepository<T extends { id?: string }> extends FakeRepository<T> {
  async findOne(options: { where?: Partial<T> }): Promise<T | null> {
    const [first] = await this.find({ where: options.where });
    return first ?? null;
  }

  increment(criteria: Partial<T>, property: keyof T & string, value: number): Promise<void> {
    for (const row of this.items.values()) {
      const matches = Object.entries(criteria).every(
        ([key, expected]) => (row as Record<string, unknown>)[key] === expected,
      );
      if (matches) {
        (row as Record<string, unknown>)[property] = Number(row[property]) + value;
      }
    }
    return Promise.resolve();
  }
}

/**
 * Base de datos en memoria para pruebas: un repositorio por entidad y un DataSource falso
 * cuyo transaction() entrega un "manager" con esos mismos repositorios.
 */
export function createFakeDatabase(entities: EntityClass[]) {
  const repos = new Map<EntityClass, FakeDbRepository<{ id?: string }>>(
    entities.map((entity) => [entity, new FakeDbRepository()]),
  );
  const manager = { getRepository: (entity: EntityClass) => repos.get(entity) };
  const dataSource = {
    transaction: <R>(work: (m: typeof manager) => Promise<R>): Promise<R> => work(manager),
  };

  return {
    providers: [
      ...entities.map((entity) => ({ provide: getRepositoryToken(entity), useValue: repos.get(entity) })),
      { provide: DataSource, useValue: dataSource },
    ],
    repo: <T extends { id?: string }>(entity: EntityClass<T>) =>
      repos.get(entity) as unknown as FakeDbRepository<T>,
  };
}
