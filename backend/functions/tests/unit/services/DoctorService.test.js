const test = require('node:test');
const assert = require('node:assert/strict');
const { DoctorService } = require('../../../src/services/DoctorService');

test('create limpa e normaliza crm, nome, telefone e email antes de persistir e enriquece especialidade', async () => {
  let receivedDoctor;
  let receivedSpecialtyIds;

  const doctorRepo = {
    create: async (data) => {
      receivedDoctor = data;
      return {
        id: 'doc-1',
        crm: data.crm,
        name: data.name,
        specialtyId: data.specialtyId,
        phone: data.phone,
        email: data.email,
        userId: data.userId ?? null,
      };
    },
  };

  const specialtyRepo = {
    findByIds: async (ids) => {
      receivedSpecialtyIds = ids;
      return new Map([['sp-1', { id: 'sp-1', name: 'Cardiologia' }]]);
    },
  };

  const service = new DoctorService(doctorRepo, specialtyRepo);

  const result = await service.create({
    crm: '  crm-sp   123.456 ',
    name: '  Dra.   Ana   Silva ',
    specialtyId: ' sp-1 ',
    phone: '(11) 99999-8888',
    email: '  ANA@Clinica.COM ',
  });

  assert.deepEqual(receivedDoctor, {
    crm: 'crm-sp 123.456',
    normalizedCrm: 'CRMSP123456',
    name: 'Dra. Ana Silva',
    normalizedName: 'dra. ana silva',
    specialtyId: 'sp-1',
    phone: '11999998888',
    email: 'ana@clinica.com',
  });
  assert.deepEqual(receivedSpecialtyIds, ['sp-1']);
  assert.deepEqual(result.specialty, { id: 'sp-1', name: 'Cardiologia' });
});

test('create rejeita CRM inválido (ausente, vazio, curto, longo ou sem alfanuméricos)', async () => {
  const service = new DoctorService({}, {});
  const base = {
    name: 'Dr. João',
    specialtyId: 'sp-1',
    phone: '11999998888',
    email: 'joao@clinica.com',
  };

  for (const crm of [undefined, '', '   ', '---', 'AB1', 'A'.repeat(31)]) {
    await assert.rejects(
      () => service.create({ ...base, crm }),
      (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );
  }
});

test('create rejeita nome, telefone ou email inválidos', async () => {
  const service = new DoctorService({}, {});
  const valid = {
    crm: 'CRM-SP 123456',
    name: 'Dr. João',
    specialtyId: 'sp-1',
    phone: '11999998888',
    email: 'joao@clinica.com',
  };

  await assert.rejects(
    () => service.create({ ...valid, name: 'A' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
  await assert.rejects(
    () => service.create({ ...valid, phone: '123' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
  await assert.rejects(
    () => service.create({ ...valid, email: 'email-invalido' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
});

test('create rejeita campos desconhecidos (whitelist)', async () => {
  const service = new DoctorService({}, {});

  await assert.rejects(
    () =>
      service.create({
        crm: 'CRM-SP 123456',
        name: 'Dr. João',
        specialtyId: 'sp-1',
        phone: '11999998888',
        email: 'joao@clinica.com',
        id: 'manual-id',
      }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
});

test('findAll usa limit padrão 20, aceita 1..100, normaliza filtros e remove duplicatas no enrich', async () => {
  let receivedQuery;
  let receivedBatchIds;

  const doctorRepo = {
    findAll: async (params) => {
      receivedQuery = params;
      return [
        { id: 'd1', name: 'Dra. Ana', specialtyId: 'sp-1' },
        { id: 'd2', name: 'Dr. Bruno', specialtyId: 'sp-1' },
      ];
    },
  };

  const specialtyRepo = {
    findByIds: async (ids) => {
      receivedBatchIds = ids;
      return new Map([['sp-1', { id: 'sp-1', name: 'Cardiologia' }]]);
    },
  };

  const service = new DoctorService(doctorRepo, specialtyRepo);

  const list = await service.findAll({ name: '  ÁNA ', specialtyId: ' sp-1 ' });
  assert.deepEqual(receivedQuery, {
    normalizedName: 'ana',
    normalizedCrm: undefined,
    specialtyId: 'sp-1',
    limit: 20,
  });
  assert.deepEqual(receivedBatchIds, ['sp-1']);
  assert.equal(list.length, 2);

  await service.findAll({ crm: 'crm-sp 12', limit: '100' });
  assert.deepEqual(receivedQuery, {
    normalizedName: undefined,
    normalizedCrm: 'CRMSP12',
    specialtyId: undefined,
    limit: 100,
  });
});

test('findAll rejeita limites inválidos e combinação simultânea de name e crm', async () => {
  const service = new DoctorService({}, {});

  for (const limit of ['0', '-1', '101', '12.5', 'abc']) {
    await assert.rejects(
      () => service.findAll({ limit }),
      (err) => err.statusCode === 400 && err.code === 'INVALID_LIMIT',
    );
  }

  await assert.rejects(
    () => service.findAll({ name: 'Ana', crm: 'CRM123' }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_FILTER_COMBINATION',
  );
});

test('findById lança 404 DOCTOR_NOT_FOUND quando repository retorna null', async () => {
  const service = new DoctorService({ findById: async () => null }, {});

  await assert.rejects(
    () => service.findById('doc-inexistente'),
    (err) => err.statusCode === 404 && err.code === 'DOCTOR_NOT_FOUND',
  );
});

test('enrich lança 500 DATA_INTEGRITY_ERROR quando especialidade está ausente', async () => {
  const service = new DoctorService(
    { findById: async () => ({ id: 'd1', name: 'Dr. X', specialtyId: 'sp-fantasma' }) },
    { findByIds: async () => new Map() },
  );

  await assert.rejects(
    () => service.findById('d1'),
    (err) => err.statusCode === 500 && err.code === 'DATA_INTEGRITY_ERROR',
  );
});

/*
 * ============================================================================
 * PRÓXIMA ENTREGA: TESTES UNITÁRIOS DE UPDATE, USER-LINK E DELETE
 * ============================================================================
 *
test('update rejeita body vazio, campos desconhecidos e userId', async () => {
  const service = new DoctorService({}, {});

  await assert.rejects(
    () => service.update('d1', {}),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );

  await assert.rejects(
    () => service.update('d1', { userId: 'uid-1' }),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
  );
});

test('updateUserLink aceita string não vazia ou null e rejeita outros formatos', async () => {
  const doctorRepo = { updateUserLink: async (id, userId) => ({ id, specialtyId: 'sp-1', userId }) };
  const specialtyRepo = { findByIds: async () => new Map([['sp-1', { id: 'sp-1', name: 'Cardio' }]]) };
  const service = new DoctorService(doctorRepo, specialtyRepo);

  const linked = await service.updateUserLink('d1', { userId: ' uid-1 ' });
  assert.equal(linked.userId, 'uid-1');

  const unlinked = await service.updateUserLink('d1', { userId: null });
  assert.equal(unlinked.userId, null);

  for (const invalid of [{}, { userId: '' }, { userId: 123 }, { userId: 'uid-1', extra: true }]) {
    await assert.rejects(
      () => service.updateUserLink('d1', invalid),
      (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR',
    );
  }
});
*/
