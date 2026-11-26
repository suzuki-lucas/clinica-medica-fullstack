const test = require('node:test');
const assert = require('node:assert/strict');
const { SpecialtyService } = require('../../../src/services/SpecialtyService');

test('create limpa espaços e normaliza o nome antes de persistir', async () => {
  let received;
  const repository = {
    create: async (data) => {
      received = data;
      return { id: 'sp-1', ...data };
    },
  };
  const service = new SpecialtyService(repository);

  const result = await service.create({ name: '  Cárdio   Pediátrica ' });

  assert.deepEqual(received, {
    name: 'Cárdio Pediátrica',
    normalizedName: 'cardio pediatrica',
  });
  assert.equal(result.id, 'sp-1');
});

test('create rejeita nome ausente, não string, vazio, curto ou longo com 400 VALIDATION_ERROR', async () => {
  const service = new SpecialtyService({});

  for (const invalid of [{}, { name: 123 }, { name: '   ' }, { name: 'A' }, { name: 'A'.repeat(101) }]) {
    await assert.rejects(
      () => service.create(invalid),
      (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );
  }
});

test('create rejeita campos desconhecidos (whitelist)', async () => {
  const service = new SpecialtyService({});

  await assert.rejects(
    () => service.create({ name: 'Cardiologia', id: 'manual', createdAt: '2026-01-01' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
});

test('findAll usa limit padrão 20, aceita 1..100 e normaliza prefixo de nome', async () => {
  let received;
  const repository = {
    findAll: async (params) => {
      received = params;
      return [];
    },
  };
  const service = new SpecialtyService(repository);

  await service.findAll({ name: '  CÁRDIO ' });
  assert.deepEqual(received, { namePrefix: 'cardio', limit: 20 });

  await service.findAll({ limit: '1' });
  assert.equal(received.limit, 1);

  await service.findAll({ limit: '100' });
  assert.equal(received.limit, 100);
});

test('findAll rejeita limites inválidos com 400 INVALID_LIMIT', async () => {
  const service = new SpecialtyService({});

  for (const limit of ['0', '-5', '101', '10.5', 'abc']) {
    await assert.rejects(
      () => service.findAll({ limit }),
      (err) => err.statusCode === 400 && err.code === 'INVALID_LIMIT',
    );
  }
});

test('findById lança 404 SPECIALTY_NOT_FOUND quando repository retorna null', async () => {
  const service = new SpecialtyService({ findById: async () => null });

  await assert.rejects(
    () => service.findById('id-inexistente'),
    (err) => err.statusCode === 404 && err.code === 'SPECIALTY_NOT_FOUND',
  );
});

test('update rejeita body vazio e campos não permitidos', async () => {
  const service = new SpecialtyService({});

  await assert.rejects(
    () => service.update('sp-1', {}),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );

  await assert.rejects(
    () => service.update('sp-1', { name: 'Neurologia', normalizedName: 'neuro' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
});
