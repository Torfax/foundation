import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DataSource } from 'typeorm';
import { createTypeOrmRuntime } from '../src/data/adapters/typeorm/createTypeOrmRuntime';

/** Una fuente de mentira: cada transacción tiene su manager, y anota si se confirmó o se deshizo. */
function fakeSource() {
  const log: string[] = [];
  let n = 0;
  const manager = (name: string) => ({ query: async (sql: string) => (log.push(`${name}: ${sql}`), []) });
  const source = {
    manager: manager('pool'),
    transaction: async (work: (m: unknown) => Promise<unknown>) => {
      const name = `tx${++n}`;
      try {
        const result = await work(manager(name));
        log.push(`${name} commit`);
        return result;
      } catch (error) {
        log.push(`${name} rollback`);
        throw error;
      }
    },
  };
  return { log, ...createTypeOrmRuntime(source as unknown as DataSource) };
}

test('lo que corre dentro de run() comparte la transacción, también anidado; fuera, usa el pool', async () => {
  const { log, connector, unitOfWork } = fakeSource();
  await connector.query('a');
  await unitOfWork.run(async () => {
    await connector.query('b');
    await unitOfWork.run(() => connector.query('c'));
  });
  await connector.query('d');
  assert.deepEqual(log, ['pool: a', 'tx1: b', 'tx1: c', 'tx1 commit', 'pool: d']);
});

test('si algo falla se deshace todo, y dos a la vez no se mezclan', async () => {
  const { log, connector, unitOfWork } = fakeSource();
  await assert.rejects(unitOfWork.run(async () => {
    await connector.query('a');
    throw new Error('no');
  }), /no/);
  assert.deepEqual(log, ['tx1: a', 'tx1 rollback']);
  log.length = 0;
  await Promise.all(['x', 'y'].map((sql) => unitOfWork.run(() => connector.query(sql))));
  assert.deepEqual(log.filter((line) => line.includes(':')).sort(), ['tx2: x', 'tx3: y']);
});
