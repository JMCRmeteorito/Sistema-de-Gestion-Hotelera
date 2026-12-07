import { randomUUID } from 'node:crypto';
import { getRepositoryToken } from '@nestjs/typeorm';

type Where<T> = Partial<T>;

/**
 * Repositorio en memoria con la parte de la API de TypeORM que usan los
 * servicios. Permite probar la lógica sin levantar PostgreSQL.
 */
export class FakeRepository<T extends { id?: string }> {
  readonly items = new Map<string, T>();

  create(data: Partial<T>): T {
    return { ...data } as T;
  }

  save(entity: T): Promise<T> {
    entity.id ??= randomUUID();
    this.items.set(entity.id, { ...entity });
    return Promise.resolve({ ...entity });
  }

  find(options: { where?: Where<T> } = {}): Promise<T[]> {
    return Promise.resolve(this.filter(options.where).map((i) => ({ ...i })));
  }

  findOneBy(where: Where<T>): Promise<T | null> {
    const found = this.filter(where)[0];
    return Promise.resolve(found ? { ...found } : null);
  }

  existsBy(where: Where<T>): Promise<boolean> {
    return Promise.resolve(this.filter(where).length > 0);
  }

  countBy(where: Where<T>): Promise<number> {
    return Promise.resolve(this.filter(where).length);
  }

  delete(id: string): Promise<void> {
    this.items.delete(id);
    return Promise.resolve();
  }

  private filter(where: Where<T> = {}): T[] {
    return [...this.items.values()].filter((item) =>
      Object.entries(where).every(
        ([key, value]) => value === undefined || (item as Record<string, unknown>)[key] === value,
      ),
    );
  }
}

export function fakeRepositoryProvider(entity: new () => object) {
  return { provide: getRepositoryToken(entity), useClass: FakeRepository };
}
