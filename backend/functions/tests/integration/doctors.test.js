const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../../src/config/firebase');

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:3001/api';
const TOKEN = process.env.TEST_AUTH_TOKEN;

async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && TOKEN) headers.Authorization = `Bearer ${TOKEN}`;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  return { status: response.status, body: json };
}

async function cleanupDoctor(doctorId, normalizedCrm) {
  if (doctorId) {
    await db.collection('doctors').doc(doctorId).delete();
  }
  if (normalizedCrm) {
    const uniqueId = `doctor_crm_${Buffer.from(normalizedCrm).toString('base64url')}`;
    await db.collection('uniqueKeys').doc(uniqueId).delete();
  }
}

test('GET /api/doctors sem token retorna 401', async () => {
  const res = await apiRequest('/doctors', { auth: false });
  assert.equal(res.status, 401);
});

test('POST /api/doctors rejeita especialidade inexistente com 404 SPECIALTY_NOT_FOUND', { skip: !TOKEN }, async () => {
  const res = await apiRequest('/doctors', {
    method: 'POST',
    body: {
      crm: `CRM-SP ${Date.now()}`,
      name: 'Dr. Sem Especialidade',
      specialtyId: 'especialidade-inexistente-999',
      phone: '11999998888',
      email: 'teste@clinica.com',
    },
  });

  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'SPECIALTY_NOT_FOUND');
});

test('Create e Read: cria médico, rejeita CRM duplicado/concorrente, lista com filtros e detalha por ID', { skip: !TOKEN }, async () => {
  const suffix = Date.now();
  const rawCrm = `CRM-SP ${suffix}`;
  const normalizedCrm = `CRMSP${suffix}`;
  let specialtyId;
  let doctorId;

  try {
    // 1. Criar especialidade temporária para o teste
    const spRes = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: `Cardiologia Medico ${suffix}` },
    });
    assert.equal(spRes.status, 201);
    specialtyId = spRes.body.data.id;

    // 2. Criar médico (201 { data })
    const createRes = await apiRequest('/doctors', {
      method: 'POST',
      body: {
        crm: `  ${rawCrm}  `,
        name: `  Dra.   Helena   ${suffix} `,
        specialtyId,
        phone: '(11) 98888-7777',
        email: `  HELENA.${suffix}@Clinica.COM `,
      },
    });
    assert.equal(createRes.status, 201);
    doctorId = createRes.body.data.id;
    assert.equal(createRes.body.data.crm, rawCrm);
    assert.equal(createRes.body.data.name, `Dra. Helena ${suffix}`);
    assert.equal(createRes.body.data.normalizedCrm, undefined);
    assert.equal(createRes.body.data.normalizedName, undefined);
    assert.deepEqual(createRes.body.data.specialty, {
      id: specialtyId,
      name: `Cardiologia Medico ${suffix}`,
    });

    // 3. Tentar duplicar CRM equivalente com caixa/pontuação diferente (409)
    const dupRes = await apiRequest('/doctors', {
      method: 'POST',
      body: {
        crm: `crm.sp.${suffix}`,
        name: 'Dr. Outro',
        specialtyId,
        phone: '11977776666',
        email: 'outro@clinica.com',
      },
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error.code, 'DOCTOR_CRM_ALREADY_EXISTS');

    // 4. Listar com filtros (specialtyId e prefixo de name)
    const listRes = await apiRequest(
      `/doctors?specialtyId=${specialtyId}&name=${encodeURIComponent(`dra. helena ${suffix}`)}&limit=10`,
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 1);
    assert.equal(listRes.body.data[0].id, doctorId);
    assert.equal(listRes.body.data[0].specialty.name, `Cardiologia Medico ${suffix}`);

    // 5. Detalhar por ID (200 { data })
    const detailRes = await apiRequest(`/doctors/${doctorId}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.id, doctorId);

    // 6. Buscar ID inexistente (404)
    const notFoundRes = await apiRequest('/doctors/id-inexistente-999');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, 'DOCTOR_NOT_FOUND');
  } finally {
    await cleanupDoctor(doctorId, normalizedCrm);
    if (specialtyId) {
      await apiRequest(`/specialties/${specialtyId}`, { method: 'DELETE' });
    }
  }
});

test('POST /api/doctors concorrente com mesmo CRM cria apenas um documento (1x 201, 1x 409)', { skip: !TOKEN }, async () => {
  const suffix = Date.now() + 1;
  const normalizedCrm = `CRMRJ${suffix}`;
  let specialtyId;
  let createdDoctorId;

  try {
    const spRes = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: `Ortopedia Medico ${suffix}` },
    });
    assert.equal(spRes.status, 201);
    specialtyId = spRes.body.data.id;

    const payloadA = {
      crm: `CRM-RJ ${suffix}`,
      name: 'Dr. Concorrente A',
      specialtyId,
      phone: '21999991111',
      email: 'a@clinica.com',
    };
    const payloadB = {
      crm: `crm rj ${suffix}`,
      name: 'Dr. Concorrente B',
      specialtyId,
      phone: '21999992222',
      email: 'b@clinica.com',
    };

    const [resA, resB] = await Promise.all([
      apiRequest('/doctors', { method: 'POST', body: payloadA }),
      apiRequest('/doctors', { method: 'POST', body: payloadB }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const created = resA.status === 201 ? resA : resB;
    const conflicted = resA.status === 409 ? resA : resB;

    createdDoctorId = created.body.data.id;
    assert.equal(conflicted.body.error.code, 'DOCTOR_CRM_ALREADY_EXISTS');
  } finally {
    await cleanupDoctor(createdDoctorId, normalizedCrm);
    if (specialtyId) {
      await apiRequest(`/specialties/${specialtyId}`, { method: 'DELETE' });
    }
  }
});
