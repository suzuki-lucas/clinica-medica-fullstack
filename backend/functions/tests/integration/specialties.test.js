/**
 * Contrato de integridade para o Passo 6 (Médicos):
 * O cadastro e a alteração de médicos devem ler o documento da especialidade
 * dentro da própria transação de escrita (db.runTransaction) para impedir
 * condição de corrida com a exclusão segura de especialidades (deleteIfUnused).
 */
const test = require('node:test');
const assert = require('node:assert/strict');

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

test('GET /api/specialties sem token retorna 401', async () => {
  const res = await apiRequest('/specialties', { auth: false });
  assert.equal(res.status, 401);
});

test('CRUD completo: cria, lista por prefixo, detalha, renomeia e exclui', { skip: !TOKEN }, async () => {
  const suffix = Date.now();
  const initialName = `  Cárdio   Teste ${suffix} `;
  const updatedName = `Cardiologia Renomeada ${suffix}`;
  let createdId;

  try {
    // 1. Criar (201)
    const createRes = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: initialName },
    });
    assert.equal(createRes.status, 201);
    createdId = createRes.body.data.id;
    assert.equal(createRes.body.data.name, `Cárdio Teste ${suffix}`);
    assert.equal(createRes.body.data.normalizedName, undefined);

    // 2. Listar com filtro por prefixo normalizado (200)
    const listRes = await apiRequest(`/specialties?name=${encodeURIComponent(`cardio teste ${suffix}`)}&limit=10`);
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.count >= 1);
    assert.ok(listRes.body.data.some((item) => item.id === createdId));

    // 3. Detalhar por ID (200)
    const detailRes = await apiRequest(`/specialties/${createdId}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.id, createdId);
    assert.equal(detailRes.body.data.normalizedName, undefined);

    // 4. Renomear (200)
    const patchRes = await apiRequest(`/specialties/${createdId}`, {
      method: 'PATCH',
      body: { name: updatedName },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.name, updatedName);
    assert.equal(patchRes.body.data.normalizedName, undefined);

    // 5. Excluir (204)
    const deleteRes = await apiRequest(`/specialties/${createdId}`, { method: 'DELETE' });
    assert.equal(deleteRes.status, 204);
    createdId = null;

    // 6. Confirmar que não existe mais (404)
    const afterDeleteRes = await apiRequest(`/specialties/${detailRes.body.data.id}`);
    assert.equal(afterDeleteRes.status, 404);
    assert.equal(afterDeleteRes.body.error.code, 'SPECIALTY_NOT_FOUND');
  } finally {
    if (createdId) {
      await apiRequest(`/specialties/${createdId}`, { method: 'DELETE' });
    }
  }
});

test('POST /api/specialties rejeita nome duplicado (409)', { skip: !TOKEN }, async () => {
  const baseName = `Dermatologia Teste ${Date.now()}`;
  let createdId;

  try {
    const first = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: baseName },
    });
    assert.equal(first.status, 201);
    createdId = first.body.data.id;

    const duplicate = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: `  ${baseName.toUpperCase()}  ` },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'SPECIALTY_NAME_ALREADY_EXISTS');
  } finally {
    if (createdId) {
      await apiRequest(`/specialties/${createdId}`, { method: 'DELETE' });
    }
  }
});

test('POST /api/specialties concorrente cria apenas um documento (1x 201, 1x 409)', { skip: !TOKEN }, async () => {
  const uniqueName = `Ortopedia Concorrente ${Date.now()}`;
  let createdId;

  try {
    const [resA, resB] = await Promise.all([
      apiRequest('/specialties', { method: 'POST', body: { name: uniqueName } }),
      apiRequest('/specialties', { method: 'POST', body: { name: `  ${uniqueName.toLowerCase()} ` } }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const created = resA.status === 201 ? resA : resB;
    const conflicted = resA.status === 409 ? resA : resB;

    createdId = created.body.data.id;
    assert.equal(conflicted.body.error.code, 'SPECIALTY_NAME_ALREADY_EXISTS');
  } finally {
    if (createdId) {
      await apiRequest(`/specialties/${createdId}`, { method: 'DELETE' });
    }
  }
});

test('PATCH /api/specialties/:id rejeita renomeação para nome ocupado (409) e preserva registro anterior', { skip: !TOKEN }, async () => {
  const suffix = Date.now();
  const nameA = `Pediatria A ${suffix}`;
  const nameB = `Neurologia B ${suffix}`;
  let idA;
  let idB;

  try {
    const resA = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: nameA },
    });
    assert.equal(resA.status, 201);
    idA = resA.body.data.id;

    const resB = await apiRequest('/specialties', {
      method: 'POST',
      body: { name: nameB },
    });
    assert.equal(resB.status, 201);
    idB = resB.body.data.id;

    const patchRes = await apiRequest(`/specialties/${idB}`, {
      method: 'PATCH',
      body: { name: `  ${nameA.toUpperCase()}  ` },
    });
    assert.equal(patchRes.status, 409);
    assert.equal(patchRes.body.error.code, 'SPECIALTY_NAME_ALREADY_EXISTS');

    const checkB = await apiRequest(`/specialties/${idB}`);
    assert.equal(checkB.status, 200);
    assert.equal(checkB.body.data.name, nameB);
    assert.equal(checkB.body.data.normalizedName, undefined);
  } finally {
    if (idA) await apiRequest(`/specialties/${idA}`, { method: 'DELETE' });
    if (idB) await apiRequest(`/specialties/${idB}`, { method: 'DELETE' });
  }
});
