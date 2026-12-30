import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BattleRecord, Persona } from '../core/types';

interface Schema extends DBSchema {
  personas: { key: string; value: Persona };
  battles: { key: string; value: BattleRecord };
}
type StoreName = 'personas' | 'battles';
type Item<S extends StoreName> = Schema[S]['value'];

/**
 * 이 브라우저의 IndexedDB 에 저장한다. 서버로는 보내지 않는다.
 * 저장이 막힌 곳(사생활 보호 창 등)에서는 메모리에 두고, persistent 를 false 로 알린다.
 */
export class SaveService {
  readonly persistent: boolean;
  private readonly db: IDBPDatabase<Schema> | null;
  private readonly memory: { [S in StoreName]: Map<string, Item<S>> } = { personas: new Map(), battles: new Map() };

  private constructor(db: IDBPDatabase<Schema> | null) {
    this.db = db;
    this.persistent = db !== null;
  }

  static async open(name = 'persona-clash'): Promise<SaveService> {
    try {
      const db = await openDB<Schema>(name, 1, {
        upgrade(database) {
          database.createObjectStore('personas', { keyPath: 'id' });
          database.createObjectStore('battles', { keyPath: 'id' });
        },
      });
      return new SaveService(db);
    } catch {
      return new SaveService(null);
    }
  }

  async all<S extends StoreName>(store: S): Promise<Item<S>[]> {
    return this.db ? ((await this.db.getAll(store)) as Item<S>[]) : [...this.memory[store].values()];
  }

  async put<S extends StoreName>(store: S, item: Item<S>): Promise<void> {
    if (this.db) await this.db.put(store, item);
    else (this.memory[store] as Map<string, Item<S>>).set(item.id, item);
  }

  async remove(store: StoreName, id: string): Promise<void> {
    if (this.db) await this.db.delete(store, id);
    else this.memory[store].delete(id);
  }

  close() {
    this.db?.close();
  }
}
