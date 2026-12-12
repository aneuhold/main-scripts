import { DR, JsonUtils } from '@aneuhold/core-ts-lib';
import { access, mkdir, readFile, writeFile } from 'fs/promises';
import path, { dirname } from 'path';
import { fileURLToPath } from 'url';
import { StoreDb } from './Store.types.js';

/**
 * Represents the secondary storage data store for the scripts.
 */
class Store {
  /**
   * The path to the localData folder. This should be targeted to one level out
   * of the root directory that way it isn't stored in the `lib` folder when
   * compiled.
   */
  static readonly #LOCALDATA_PATH = path.join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    'localData'
  );

  /**
   * The database store path. This is relative to the root of the project
   */
  static readonly #DB_PATH = path.join(Store.#LOCALDATA_PATH, 'storeDb.json');

  /**
   * Holds the database in-memory for use.
   */
  static #db: StoreDb | undefined;

  /**
   * Sets a value on the db.
   *
   * @param key the name of the key
   * @param value the value to assign to the key
   */
  static async set<T extends keyof StoreDb>(
    key: T,
    value: StoreDb[T]
  ): Promise<void> {
    await Store.#checkDb();
    if (!Store.#db) {
      return;
    }
    Store.#db[key] = value;
    await Store.#writeDb(Store.#db);
  }

  static async get<T extends keyof StoreDb>(
    key: T
  ): Promise<StoreDb[T] | null> {
    await Store.#checkDb();
    if (!Store.#db) {
      return null;
    }
    return Store.#db[key];
  }

  /**
   * Type guard that checks whether an unknown value matches the {@link StoreDb}
   * shape.
   *
   * @param value the value to narrow
   */
  static #isStoreDb(value: unknown): value is StoreDb {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  static async #writeDb(updatedDb: StoreDb) {
    DR.logger.verbose.info('Attempting to write to the store db file...');
    await writeFile(Store.#DB_PATH, JSON.stringify(updatedDb), {
      flag: 'w+'
    });
  }

  static async #checkDb() {
    if (!Store.#db) {
      Store.#db = await Store.#getDb();
    }
  }

  static async #getDb(): Promise<StoreDb> {
    try {
      DR.logger.verbose.info(`Checking to see if ${Store.#DB_PATH} exists`);
      await access(Store.#DB_PATH);
      DR.logger.verbose.info(`${Store.#DB_PATH} exists...`);
      return JsonUtils.parseWithGuard(
        await readFile(Store.#DB_PATH, 'utf-8'),
        Store.#isStoreDb
      );
    } catch {
      // DB doesn't exist, so write the file first.
      DR.logger.verbose.info('Creating the database...');
      try {
        await access(Store.#LOCALDATA_PATH);
        DR.logger.verbose.success(`${Store.#LOCALDATA_PATH} exists.`);
      } catch {
        DR.logger.verbose.error(
          `${Store.#LOCALDATA_PATH} doesn't exist. Creating now...`
        );
        await mkdir(Store.#LOCALDATA_PATH);
      }
      await writeFile(Store.#DB_PATH, '{}', { flag: 'w+' });
      DR.logger.verbose.success(`Created ${Store.#DB_PATH}`);
      return {};
    }
  }
}

export default Store;
