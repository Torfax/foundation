import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildUpdatePatch, createUpdateConfig, Writer } from '../src/data/writer';
import type { ReadCriteria } from '../src/data/reader/criteria/ReadCriteria';

type Item = { id: number; name: string; status: string | null; isActive: boolean; amount: number; startsAt: Date };
const config = createUpdateConfig<Item>()(['name', 'status', 'isActive', 'amount', 'startsAt'] as const);
const current: Item = {
  id: 1, name: 'Alpha', status: 'open', isActive: true, amount: 5, startsAt: new Date('2026-01-01T10:00:00.000Z'),
};

function fixture(found: Item | null = null) {
  const calls: Array<[string, ...unknown[]]> = [];
  const writer = new Writer<any, Item>(
    { translate: (criteria: ReadCriteria<any>) => ({ where: { criteria } }) },
    {
      find: async () => [], findOne: async () => found, findAndCount: async () => [[], 0] as [Item[], number],
      count: async () => 0, exists: async () => true,
    },
    {
      create: async (data) => (calls.push(['create', data]), data as Item),
      createMany: async (data) => (calls.push(['createMany', data]), data as Item[]),
      updateById: async (id, patch) => (calls.push(['updateById', id, patch]), { affected: 1 }),
      updateByCriteria: async (query, patch) => (calls.push(['updateByCriteria', query, patch]), { affected: 2 }),
      updateMany: async (query, patch) => (calls.push(['updateMany', query, patch]), { affected: 3 }),
      deleteById: async (id) => (calls.push(['deleteById', id]), { affected: 1 }),
      deleteByCriteria: async (query) => (calls.push(['deleteByCriteria', query]), { affected: 1 }),
    },
  );
  return { writer, calls };
}

test('un parche directo se escribe; uno vacío no llega a la base', async () => {
  const { writer, calls } = fixture();
  assert.deepEqual(await writer.updateById(1, { name: 'Beta' }, { config }), {
    updateData: { name: 'Beta' }, affected: 1, updated: true,
  });
  assert.deepEqual(await writer.updateById(1, { name: undefined }, { config }), {
    updateData: {}, affected: 0, updated: false,
  });
  assert.deepEqual(calls, [['updateById', 1, { name: 'Beta' }]]);
});

test('por criterio, la consulta sale del traductor', async () => {
  const { writer, calls } = fixture();
  const criteria: ReadCriteria<any> = { filters: [{ field: 'amount', operator: 'gt', value: 0 }] };
  assert.equal((await writer.updateByCriteria(criteria, { isActive: false }, { config })).affected, 2);
  assert.equal((await writer.updateMany(criteria, { amount: 0 }, { config })).affected, 3);
  await writer.deleteByCriteria(criteria);
  assert.deepEqual(calls, [
    ['updateByCriteria', { where: { criteria } }, { isActive: false }],
    ['updateMany', { where: { criteria } }, { amount: 0 }],
    ['deleteByCriteria', { where: { criteria } }],
  ]);
});

test('comparado: sólo escribe lo que cambió, y dice el antes y el después', async () => {
  const { writer, calls } = fixture(current);
  const same = await writer.updateByIdCompared(1, { name: 'Alpha' }, { config });
  assert.equal(same.updated, false);
  assert.equal(same.skippedReason, 'NO_CHANGES');
  const changed = await writer.updateByIdCompared(1, { name: 'Alpha', amount: 8 }, { config });
  assert.deepEqual(changed.changes, { amount: [5, 8] });
  assert.deepEqual(calls, [['updateById', 1, { amount: 8 }]]);
});

test('null, false y 0 son valores; undefined es no mandarlo; una fecha se compara por su instante', () => {
  assert.deepEqual(buildUpdatePatch(current, { status: null, isActive: false, amount: 0 }, config).updateData, {
    status: null, isActive: false, amount: 0,
  });
  assert.equal(buildUpdatePatch(current, { name: undefined }, config).hasChanges, false);
  assert.equal(buildUpdatePatch(current, { startsAt: new Date('2026-01-01T10:00:00.000Z') }, config).hasChanges, false);
});

test('un campo que no está permitido se rechaza, o se ignora si no es estricto', () => {
  const patch = { id: 2, name: 'Beta' } as Partial<Item>;
  assert.throws(() => buildUpdatePatch(current, patch, config), /Field "id" is not allowed/);
  assert.deepEqual(buildUpdatePatch(current, patch, config, { strict: false }).updateData, { name: 'Beta' });
});
