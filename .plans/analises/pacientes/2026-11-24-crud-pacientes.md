# Análise de Implementação: CRUD de Pacientes

### 1. Objetivo

Detalhar a implementação do **Passo 5 — Implementar Pacientes** do plano do MVP da clínica médica.

O resultado esperado é uma API REST interna e autenticada capaz de:

- cadastrar pacientes;
- garantir CPF válido e único, inclusive sob requisições concorrentes;
- listar pacientes com filtro por prefixo do nome ou CPF exato;
- consultar os detalhes de um paciente;
- atualizar somente os campos permitidos;
- excluir um paciente apenas quando não existir consulta relacionada;
- preservar os contratos HTTP, autenticação e tratamento de erros definidos nos passos anteriores.

A análise cobre somente o backend. A interface de pacientes pertence ao Passo 10 do plano.

### 2. Contexto atual

Pacientes é uma funcionalidade nova. Não existem `PatientRepository.js`, `PatientService.js`, `PatientController.js`, `routes/patients.js`, validadores do domínio ou testes.

O backend atual permanece como template com TODOs nas áreas de Firebase, servidor, rotas, autenticação, usuários e erros. Portanto, a implementação depende de:

1. **Passo 1:** `db` real exportado por `src/config/firebase.js` e ambiente Firebase configurado.
2. **Passo 2:** `app.js`, `AppError`, `asyncHandler`, 404 e error handler.
3. **Passo 3:** `authMiddleware` verificando token e carregando o perfil interno.

O plano define os campos funcionais `id`, `name`, `cpf`, `birthDate`, `email`, `phone` e `address`, além de `createdAt` e `updatedAt`. Para suportar busca por nome no Firestore, a implementação também precisa do campo técnico `normalizedName`.

O paciente não possui conta e nunca acessa o sistema. Seus dados são operados exclusivamente por usuários internos autenticados.

### 3. Solução proposta

#### 3.1 Fluxo em camadas

Preservar a arquitetura do projeto:

```text
patientsRouter
  -> authMiddleware
  -> PatientController
  -> PatientService
  -> PatientRepository
  -> Firestore
```

- Router: métodos HTTP, autenticação e adaptação async.
- Controller: extrai `body`, `params` e `query`; define status e envelope.
- Service: valida, normaliza, aplica whitelist e transforma ausência/conflito em `AppError`.
- Repository: queries, serialização e transações Firestore.

#### 3.2 Documento persistido

Coleção `patients`:

```json
{
  "name": "Maria da Silva",
  "normalizedName": "maria da silva",
  "cpf": "12345678909",
  "birthDate": "1985-06-12",
  "email": "maria@example.com",
  "phone": "11999999999",
  "address": "Rua Exemplo, 100, São Paulo - SP",
  "createdAt": "Timestamp do servidor",
  "updatedAt": "Timestamp do servidor"
}
```

Decisões de representação:

- `cpf`: somente 11 dígitos.
- `birthDate`: string canônica `YYYY-MM-DD`, não `Timestamp`. Data civil de nascimento não representa um instante e não deve mudar por fuso horário.
- `phone`: somente dígitos no MVP; regra brasileira proposta de 10 ou 11 dígitos.
- `email`: minúsculo ou `null` quando não informado.
- `address`: texto simples, conforme assunção do plano.
- `normalizedName`: minúsculo, sem acentos e com espaços compactados.

#### 3.3 Validações

- `name`: obrigatório, string limpa, proposta de 2–120 caracteres.
- `cpf`: obrigatório, 11 dígitos, não pode ser sequência repetida e deve passar pelos dois dígitos verificadores.
- `birthDate`: obrigatório, formato estrito `YYYY-MM-DD`, data real e não futura no fuso `CLINIC_TIMEZONE`.
- `email`: opcional; se informado, validar formato e normalizar para minúsculas. String vazia vira `null` ou é rejeitada; recomendação: virar `null` para formulários.
- `phone`: obrigatório; remover caracteres de formatação e aceitar 10–11 dígitos no MVP brasileiro.
- `address`: obrigatório, texto simples, proposta de 5–300 caracteres.
- Create aceita somente esses seis campos.
- Update aceita um subconjunto não vazio desses seis campos.

#### 3.4 Unicidade de CPF

Usar a coleção técnica já prevista `uniqueKeys`, com ID determinístico seguro `patient_cpf_<11-dígitos>`:

```json
{
  "type": "patientCpf",
  "value": "12345678909",
  "resourceId": "patient-id"
}
```

- Create reserva CPF e cria paciente na mesma transação.
- Update que altera CPF reserva a chave nova, atualiza o paciente e libera a chave antiga na mesma transação.
- Delete remove paciente e chave na mesma transação, somente se não houver consultas.

Uma query seguida de escrita não garante unicidade sob concorrência e não deve ser usada como constraint.

#### 3.5 Listagem e filtros

Contrato: `GET /api/patients?name=&cpf=&limit=`.

- `limit` padrão 20, mínimo 1 e máximo 100.
- Sem CPF: ordenar por `normalizedName` e aplicar busca por prefixo com `startAt`/`endAt`.
- Com CPF: normalizar/validar CPF, localizar a chave única e buscar diretamente o `resourceId`; resultado terá zero ou um item.
- Se `name` e `cpf` forem enviados juntos, primeiro localizar pelo CPF e depois verificar se o nome começa com o prefixo normalizado. Isso evita query composta desnecessária e mantém semântica de interseção.
- Retorno: `{ data: [...], count: N }`.

Busca por substring/fuzzy e paginação por cursor ficam fora do MVP.

#### 3.6 Exclusão e integridade com consultas

Antes de excluir, consultar `appointments.where('patientId', '==', id).limit(1)`. Qualquer histórico — agendado ou cancelado — bloqueia exclusão com `409 PATIENT_IN_USE`, conforme recomendação do plano.

Para segurança concorrente:

- `deleteIfUnused` deve fazer leitura do paciente e da query de consultas dentro da transação;
- o futuro `AppointmentRepository` deve ler o paciente dentro da transação que cria/altera a consulta.

Se `transaction.get(query)` não for suportado como esperado pela versão/emulador, usar um contador ou marcador de referências mantido transacionalmente no paciente. Não fazer check fora de transação sem aceitar/documentar a corrida.

#### 3.7 Contrato HTTP

| Operação | Sucesso | Erros principais |
|---|---|---|
| `POST /api/patients` | `201 { data }` | `400 VALIDATION_ERROR`, `409 PATIENT_CPF_ALREADY_EXISTS` |
| `GET /api/patients` | `200 { data, count }` | `400 INVALID_FILTER`, `400 INVALID_LIMIT` |
| `GET /api/patients/:id` | `200 { data }` | `404 PATIENT_NOT_FOUND` |
| `PATCH /api/patients/:id` | `200 { data }` | `400 VALIDATION_ERROR`, `404`, `409` |
| `DELETE /api/patients/:id` | `204` | `404`, `409 PATIENT_IN_USE` |

Todos os endpoints exigem autenticação interna. Até a matriz de permissões ser definida, recepcionistas e médicos autenticados podem executar o CRUD.

### 4. Funções e componentes envolvidos

#### `normalizePatientName` — proposta em `src/utils/patientValidators.js`

- **Entrada:** `name` bruto.
- **Processamento:** valida string, trim, compacta espaços, aplica limites e gera versão sem caixa/acentos.
- **Saída:** `{ name, normalizedName }`.
- **Integrações:** create, update e filtro por nome no service.

#### `normalizeAndValidateCpf` — proposta

- **Entrada:** CPF formatado ou somente dígitos.
- **Processamento:** remove não dígitos, exige 11, rejeita sequências iguais e calcula dois verificadores.
- **Saída:** CPF com 11 dígitos.
- **Integrações:** create, update e filtro por CPF.
- **Regra:** mensagens/logs não devem incluir CPF completo.

#### `validateBirthDate` — proposta

- **Entrada:** string `YYYY-MM-DD`.
- **Processamento:** regex estrita, valida calendário e compara com a data corrente de `CLINIC_TIMEZONE`.
- **Saída:** a mesma string canônica.
- **Integrações:** create/update.
- **Regra:** não usar apenas `new Date(string)` para aceitar datas, pois normalizações silenciosas e UTC podem gerar erros.

#### `normalizeEmail`, `normalizePhone`, `normalizeAddress` — propostas

- **Entrada:** valores do formulário.
- **Processamento:** limpeza e validação proporcional ao MVP.
- **Saída:** email minúsculo/null, telefone em dígitos e endereço limpo.
- **Integrações:** service.

#### `PatientRepository.create` — proposta

- **Entrada:** paciente completamente validado.
- **Processamento:** transação verifica/reserva `uniqueKeys`, cria documento e timestamps do servidor.
- **Saída:** paciente persistido e serializado.
- **Erros:** `409 PATIENT_CPF_ALREADY_EXISTS`.

#### `PatientRepository.findAll` — proposta

- **Entrada:** `{ namePrefix?, cpf?, limit }`.
- **Processamento:** CPF usa unique key e acesso direto; caso contrário, query ordenada por nome com prefixo/limite.
- **Saída:** array de zero a `limit` pacientes.
- **Regra:** repository recebe filtros já normalizados.

#### `PatientRepository.findById` — proposta

- **Entrada:** ID.
- **Processamento:** leitura direta do documento.
- **Saída:** paciente ou `null`.
- **Regra:** 404 é responsabilidade do service.

#### `PatientRepository.update` — proposta

- **Entrada:** ID e patch validado.
- **Processamento:** transação lê o paciente; quando CPF muda, lê/reserva a chave nova e remove a antiga; atualiza somente campos permitidos e `updatedAt`.
- **Saída:** paciente atualizado.
- **Regras:** preservar `createdAt`; não alterar chave de CPF se o valor normalizado não mudou.

#### `PatientRepository.deleteIfUnused` — proposta

- **Entrada:** ID.
- **Processamento:** transação lê paciente e uma consulta associada; bloqueia se existir; caso contrário remove documento e chave CPF.
- **Saída:** `undefined`.
- **Regra:** sem cascade e sem apagar histórico.

#### Métodos de `PatientService` — proposta

- `create(data)`: whitelist, valida todos os campos e delega create.
- `findAll(filters)`: valida filtros/limit e normaliza nome/CPF.
- `findById(id)`: converte ausência em 404.
- `update(id, patch)`: exige patch não vazio, whitelist e valida somente campos presentes.
- `delete(id)`: delega exclusão protegida.
- **Integrações:** validators, repository e `AppError`.

#### Métodos de `PatientController` — proposta

- `create`, `findAll`, `findById`, `update`, `delete`.
- **Entrada:** objetos Express.
- **Processamento:** extração e status/envelope; nenhuma regra de domínio.
- **Saída:** 201, 200 ou 204.
- **Integrações:** service e `asyncHandler` por meio das rotas.

#### `patientsRouter` — proposta

- **Responsabilidade:** mapear as cinco rotas.
- **Integrações:** controller, `asyncHandler` e autenticação definida no Passo 3.
- **Regra:** não duplicar `authMiddleware` se já aplicado no router principal.

### 5. Arquivos envolvidos

| Classificação | Caminho | Situação atual | Responsabilidade prevista | Etapa |
|---|---|---|---|---|
| CRIAR | `backend/functions/src/repositories/PatientRepository.js` | Não existe | Persistência, queries e transações | 2, 5–6 |
| CRIAR | `backend/functions/src/services/PatientService.js` | Não existe | Validação e regras do paciente | 3, 5–6 |
| CRIAR | `backend/functions/src/controllers/PatientController.js` | Não existe | Tradução HTTP | 4 |
| CRIAR | `backend/functions/src/routes/patients.js` | Não existe | Rotas autenticadas | 4 |
| CRIAR | `backend/functions/src/utils/patientValidators.js` | Não existe | CPF, nascimento, nome, email, telefone e endereço | 1 |
| MODIFICAR | `backend/functions/src/routes/index.js` | Existe, incompleto | Montar router em `/patients` | 4 |
| CRIAR | `backend/functions/tests/unit/utils/patientValidators.test.js` | Não existe | Testar CPF/data/normalizações | 7 |
| CRIAR | `backend/functions/tests/unit/services/PatientService.test.js` | Não existe | Testar regras com repository falso | 7 |
| CRIAR | `backend/functions/tests/integration/patients.test.js` | Não existe | Testar API e Firestore Emulator | 7 |
| REUTILIZAR | `backend/functions/src/config/firebase.js` | Depende do Passo 1 | Fornecer `db` | 2 |
| REUTILIZAR | `backend/functions/src/errors/AppError.js` | Proposto no Passo 2 | Erros 400/404/409 | 1–7 |
| REUTILIZAR | `backend/functions/src/utils/asyncHandler.js` | Proposto no Passo 2 | Encaminhar rejeições | 4 |
| REUTILIZAR | `backend/functions/src/middlewares/auth.js` | Depende do Passo 3 | Proteger rotas | 4 |
| REUTILIZAR | `backend/functions/src/middlewares/error.js` | Depende do Passo 2 | Formatar erros | 1–7 |

Não é necessário criar frontend nem implementar Consultas neste passo.

### 6. Diagrama de implementação

```mermaid
sequenceDiagram
    actor U as Usuário interno
    participant R as patientsRouter
    participant A as authMiddleware
    participant C as PatientController
    participant S as PatientService
    participant P as PatientRepository
    participant F as Firestore
    participant E as errorMiddleware

    U->>R: POST /api/patients + Bearer token
    R->>A: validar sessão/perfil
    A-->>R: req.user
    R->>C: create(req, res)
    C->>S: create(req.body)
    S->>S: whitelist + validar/normalizar
    S->>P: create(patientData)
    P->>F: transaction patients + uniqueKeys
    alt CPF livre
        F-->>P: commit
        P-->>C: paciente criado
        C-->>U: 201 { data }
    else CPF reservado
        P-->>E: AppError 409
        E-->>U: PATIENT_CPF_ALREADY_EXISTS
    end
```

```mermaid
flowchart TD
    D[DELETE /api/patients/:id] --> S[PatientService.delete]
    S --> T[Transação Firestore]
    T --> P{Paciente existe?}
    P -->|não| N[404 PATIENT_NOT_FOUND]
    P -->|sim| A{Existe appointment com patientId?}
    A -->|sim| C[409 PATIENT_IN_USE]
    A -->|não| X[Excluir patient + uniqueKey CPF]
    X --> OK[204]
```

### 7. Passo a passo de implementação

Os blocos são exemplos para a implementação futura e não foram aplicados ao código.

#### Passo 1 — Criar validadores e normalizadores do paciente

**Arquivo:** novo `src/utils/patientValidators.js`.

Centralizar as regras para que create, update e filtros compartilhem o mesmo comportamento.

```js
const { AppError } = require('../errors/AppError');

function normalizeAndValidateCpf(value) {
  const cpf = String(value ?? '').replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CPF inválido.', { field: 'cpf' });
  }

  const calculateDigit = (length) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(cpf[index]) * (length + 1 - index);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  if (calculateDigit(9) !== Number(cpf[9]) || calculateDigit(10) !== Number(cpf[10])) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CPF inválido.', { field: 'cpf' });
  }

  return cpf;
}

function normalizePatientName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Nome inválido.', { field: 'name' });
  }
  return {
    name,
    normalizedName: name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'),
  };
}
```

Adicionar funções separadas para nascimento, email, telefone e endereço. Não retornar o valor sensível em mensagens de erro.

#### Passo 2 — Validar data civil sem deslocamento de fuso

**Arquivo:** `src/utils/patientValidators.js`.

Validar componentes explicitamente e comparar strings canônicas. A data atual deve usar `CLINIC_TIMEZONE`.

```js
function getTodayInTimeZone(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function validateBirthDate(value, timeZone = process.env.CLINIC_TIMEZONE) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match || !timeZone) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Data de nascimento inválida.', {
      field: 'birthDate',
    });
  }

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const isRealDate = date.getUTCFullYear() === Number(year)
    && date.getUTCMonth() === Number(month) - 1
    && date.getUTCDate() === Number(day);

  if (!isRealDate || value > getTodayInTimeZone(timeZone)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Data de nascimento inválida.', {
      field: 'birthDate',
    });
  }
  return value;
}
```

Configuração ausente de timezone é erro de bootstrap, não erro do usuário. Na implementação final, validar `CLINIC_TIMEZONE` na inicialização para não transformar falha interna em 400.

#### Passo 3 — Implementar o repository e serialização

**Arquivo:** novo `src/repositories/PatientRepository.js`.

Configurar referências, mapper de Timestamp e chave técnica de CPF. Não capturar erros apenas para recriar `Error`, pois isso perde `AppError.code`.

```js
const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');

function cpfKey(cpf) {
  return `patient_cpf_${cpf}`;
}

function toPatient(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  return {
    id: snapshot.id,
    name: data.name,
    cpf: data.cpf,
    birthDate: data.birthDate,
    email: data.email ?? null,
    phone: data.phone,
    address: data.address,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
  };
}

class PatientRepository {
  constructor() {
    this.collection = db.collection('patients');
    this.uniqueKeys = db.collection('uniqueKeys');
    this.appointments = db.collection('appointments');
  }

  async findById(id) {
    return toPatient(await this.collection.doc(id).get());
  }
}

module.exports = { PatientRepository };
```

`normalizedName` pode permanecer interno e não precisa ser exposto na resposta.

#### Passo 4 — Implementar o service com whitelist e atualização parcial

**Arquivo:** novo `src/services/PatientService.js`.

Injetar repository no construtor para testes. Create valida todos; update valida somente os presentes.

```js
const ALLOWED_FIELDS = ['name', 'cpf', 'birthDate', 'email', 'phone', 'address'];

function assertAllowedFields(data, { requireOne = false } = {}) {
  const fields = Object.keys(data ?? {});
  const unknown = fields.filter((field) => !ALLOWED_FIELDS.includes(field));
  if (unknown.length || (requireOne && fields.length === 0)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Payload inválido.', {
      fields: unknown,
    });
  }
}

class PatientService {
  constructor(repository = new PatientRepository()) {
    this.repository = repository;
  }

  async create(data = {}) {
    assertAllowedFields(data);
    const patient = validatePatient(data, { partial: false });
    return this.repository.create(patient);
  }

  async update(id, data = {}) {
    assertAllowedFields(data, { requireOne: true });
    const patch = validatePatient(data, { partial: true });
    return this.repository.update(id, patch);
  }
}
```

`validatePatient` proposta deve compor as funções do utilitário e adicionar `normalizedName` quando `name` estiver presente.

#### Passo 5 — Implementar controller, rotas e montagem

**Arquivos:** novos `PatientController.js`, `routes/patients.js`; modificar `routes/index.js`.

```js
class PatientController {
  constructor(service = new PatientService()) {
    this.service = service;
  }

  async create(req, res) {
    const patient = await this.service.create(req.body);
    return res.status(201).json({ data: patient });
  }

  async findAll(req, res) {
    const patients = await this.service.findAll(req.query);
    return res.status(200).json({ data: patients, count: patients.length });
  }

  async findById(req, res) {
    return res.status(200).json({ data: await this.service.findById(req.params.id) });
  }

  async update(req, res) {
    return res.status(200).json({ data: await this.service.update(req.params.id, req.body) });
  }

  async delete(req, res) {
    await this.service.delete(req.params.id);
    return res.status(204).send();
  }
}
```

```js
const patientsRouter = Router();
const controller = new PatientController();

patientsRouter.post('/', asyncHandler(controller.create.bind(controller)));
patientsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));
patientsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));
patientsRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
patientsRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

// routes/index.js, após autenticação global do Passo 3:
router.use('/patients', patientsRouter);
```

Se autenticação não for global no router, aplicá-la uma única vez no grupo.

#### Passo 6 — Implementar criação e troca de CPF transacionais

**Arquivo:** `PatientRepository.js`.

```js
async create(data) {
  const patientRef = this.collection.doc();
  const uniqueRef = this.uniqueKeys.doc(cpfKey(data.cpf));

  await db.runTransaction(async (transaction) => {
    const uniqueSnapshot = await transaction.get(uniqueRef);
    if (uniqueSnapshot.exists) {
      throw new AppError(409, 'PATIENT_CPF_ALREADY_EXISTS', 'Já existe paciente com esse CPF.');
    }

    transaction.create(patientRef, {
      ...data,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.create(uniqueRef, {
      type: 'patientCpf',
      value: data.cpf,
      resourceId: patientRef.id,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return this.findById(patientRef.id);
}
```

Atualização de CPF:

```js
// Dentro de uma única transação:
// 1. Ler patientRef; se ausente, lançar PATIENT_NOT_FOUND.
// 2. Comparar cpf atual e patch.cpf.
// 3. Se mudou, ler a nova uniqueKey antes de qualquer escrita.
// 4. Se ocupada por outro resourceId, lançar PATIENT_CPF_ALREADY_EXISTS.
// 5. Atualizar somente patch + updatedAt.
// 6. Criar nova chave e apagar chave antiga quando CPF mudou.
// 7. Após commit, reler o paciente para responder.
```

Todas as leituras da transação devem ocorrer antes das escritas.

#### Passo 7 — Implementar filtros e exclusão protegida

**Arquivo:** `PatientRepository.js` e `PatientService.js`.

```js
async findAll({ namePrefix, cpf, limit }) {
  if (cpf) {
    const keySnapshot = await this.uniqueKeys.doc(cpfKey(cpf)).get();
    if (!keySnapshot.exists) return [];
    const patient = await this.findById(keySnapshot.data().resourceId);
    if (!patient) return [];

    const matchesName = !namePrefix
      || patient.name.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .startsWith(namePrefix);
    return matchesName ? [patient] : [];
  }

  let query = this.collection.orderBy('normalizedName').limit(limit);
  if (namePrefix) {
    query = this.collection
      .orderBy('normalizedName')
      .startAt(namePrefix)
      .endAt(`${namePrefix}\uf8ff`)
      .limit(limit);
  }
  const snapshot = await query.get();
  return snapshot.docs.map(toPatient);
}
```

Para evitar renormalizar nome já serializado no ramo CPF, o repository pode retornar `normalizedName` apenas internamente ou fazer essa comparação antes de mapear o snapshot.

```js
async deleteIfUnused(id) {
  const patientRef = this.collection.doc(id);
  await db.runTransaction(async (transaction) => {
    const patientSnapshot = await transaction.get(patientRef);
    if (!patientSnapshot.exists) {
      throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
    }

    const query = this.appointments.where('patientId', '==', id).limit(1);
    const appointmentSnapshot = await transaction.get(query);
    if (!appointmentSnapshot.empty) {
      throw new AppError(409, 'PATIENT_IN_USE', 'Paciente possui consultas vinculadas.');
    }

    transaction.delete(this.uniqueKeys.doc(cpfKey(patientSnapshot.data().cpf)));
    transaction.delete(patientRef);
  });
}
```

Confirmar `transaction.get(query)` no Emulator antes de considerar a garantia concluída.

#### Passo 8 — Criar testes e registrar o contrato com Consultas

**Arquivos:** testes unitários/integração e documentação técnica do backend.

```js
test('duas criações concorrentes não duplicam CPF', async () => {
  const payload = validPatient({ cpf: '529.982.247-25' });
  const results = await Promise.allSettled([
    authenticatedRequest.post('/api/patients').send(payload),
    authenticatedRequest.post('/api/patients').send(payload),
  ]);

  const statuses = results.map((result) => result.value?.status).sort();
  assert.deepEqual(statuses, [201, 409]);
});
```

Contrato futuro para `AppointmentRepository`:

```js
// Não implementar no Passo 5. Exemplo do Passo 7 do plano:
await db.runTransaction(async (transaction) => {
  const patientSnapshot = await transaction.get(patientRef);
  if (!patientSnapshot.exists) {
    throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
  }
  // Ler médico/slot antes das escritas e então criar appointment.
});
```

Cobrir validators isoladamente, service com repository falso e API com Auth/Firestore Emulator.

### 8. Regras e cuidados

- **Paciente não autentica:** não criar Firebase Auth, senha, role ou endpoint público.
- **CPF obrigatório:** o plano assume obrigatório inclusive para todos os perfis; exceções para estrangeiros/recém-nascidos permanecem pendentes.
- **CPF em logs:** não registrar valor completo, body da requisição ou chave técnica.
- **Data civil:** persistir `YYYY-MM-DD`; não converter nascimento para meia-noite UTC/local.
- **Timezone:** validar `CLINIC_TIMEZONE` no bootstrap. A comparação de data futura depende dele.
- **Email opcional:** `null` representa ausência; não usar string vazia persistida.
- **Telefone:** somente dígitos é formato interno do MVP; a UI poderá aplicar máscara.
- **Campos desconhecidos:** recomendação de rejeitar para impedir mass assignment e detectar clientes desatualizados.
- **Unicidade:** somente `uniqueKeys` transacional garante CPF único.
- **Atualização parcial:** validar somente campos presentes, mas nunca aceitar patch vazio.
- **Exclusão:** qualquer consulta, inclusive cancelada, preserva o histórico e bloqueia delete.
- **Sem cascade:** não apagar consultas para permitir exclusão do paciente.
- **Listagem:** filtro de nome é prefixo; CPF é exato; limite é obrigatório internamente.
- **Dados sensíveis:** todos os endpoints são protegidos; respostas não devem ser cacheadas publicamente. Pode-se adicionar `Cache-Control: no-store` globalmente às rotas clínicas.
- **Erros:** não reconstruir `AppError` no repository; deixar o middleware global formatar.
- **Concorrência futura:** criação/alteração de consulta deve ler o paciente na transação.

### 9. Validação da solução

#### Testes unitários dos validadores

1. CPF formatado válido retorna 11 dígitos.
2. CPF com dígitos inválidos, tamanho incorreto ou sequência repetida é rejeitado.
3. Data válida, ano bissexto e data atual são aceitos.
4. Data inexistente, formato alternativo e data futura são rejeitados.
5. Nome limpa espaços e gera `normalizedName` sem acento/caixa.
6. Email ausente vira `null`; email inválido falha; email válido fica minúsculo.
7. Telefone formatado vira dígitos; tamanhos inválidos falham.
8. Endereço vazio/fora dos limites falha.

#### Testes do service

1. Create exige todos os campos obrigatórios.
2. Create/update rejeitam campos desconhecidos.
3. Update vazio falha; patch parcial válido chama repository corretamente.
4. FindById ausente retorna `PATIENT_NOT_FOUND`.
5. Filtros e limite são normalizados/validados.

#### Integração Firestore/API

1. CRUD completo com status e envelopes corretos.
2. Criação grava paciente e unique key atomicamente.
3. CPFs equivalentes com/sem máscara resultam em 409.
4. Duas criações concorrentes geram apenas um paciente.
5. Troca de CPF atualiza chaves atomicamente.
6. Conflito ao trocar CPF preserva documento e chaves originais.
7. Nome lista em ordem e filtra por prefixo normalizado.
8. CPF filtra exatamente e pode ser combinado com nome.
9. Exclusão sem consulta remove paciente/chave e retorna 204.
10. Exclusão com consulta agendada ou cancelada retorna 409 sem apagar dados.
11. Rotas sem token/perfil válido retornam 401/403.
12. Respostas de erro não expõem stack, CPF ou detalhes Firebase.

#### Critérios de conclusão

- Cinco endpoints estão disponíveis sob `/api/patients` e autenticados.
- CPF é válido, normalizado e único sob concorrência.
- Nascimento é uma data civil válida e não futura.
- Payloads obedecem whitelist e update parcial.
- Listagem tem limite e filtros documentados.
- Exclusão não deixa consultas órfãs nem apaga histórico.
- Camadas permanecem separadas e erros seguem o contrato global.
- Testes unitários, integração e concorrência cobrem as regras críticas.

### 10. Referências e pendências

#### Referências

- Plano: `.plans/2026-11-24-mvp-clinica-medica.md`, Passo 5, contrato de Pacientes, validações e decisões Firestore.
- Infraestrutura HTTP: `.plans/analises/backend-http/2026-11-24-infraestrutura-http-padrao-erros.md`.
- Autenticação: `.plans/analises/autenticacao/2026-11-24-autenticacao-autorizacao-perfil-usuario.md`.
- Padrão transacional: `.plans/analises/especialidades/2026-11-24-crud-especialidades.md`.

#### Pendências não bloqueantes

1. **CPF obrigatório para exceções:** confirmar tratamento de estrangeiros e recém-nascidos sem CPF. O plano atual exige CPF.
2. **Telefone:** confirmar regra brasileira de 10–11 dígitos ou adotar formato internacional E.164. A proposta segue o escopo brasileiro indicado pelo CPF.
3. **Limites de texto:** confirmar nome 2–120 e endereço 5–300 caracteres.
4. **Campos desconhecidos:** recomendação é retornar 400, mas ainda não existe política global implementada.
5. **Email vazio:** recomendação é normalizar para `null`, não rejeitar.
6. **Exclusão histórica:** recomendação do plano é bloquear por qualquer consulta, inclusive cancelada. Alternativa futura é inativação lógica do paciente.
7. **Transação com query:** validar `transaction.get(query)` na versão `firebase-admin ^12.0.0` e Emulator; se inviável, usar contador de referências transacional.
8. **Idade impossível:** o plano proíbe apenas futuro. Pode-se adicionar limite razoável (por exemplo 130 anos), mas isso exige decisão de negócio.

#### Divergência entre plano e estado atual

O plano pressupõe os Passos 1–3 concluídos, mas o código atual ainda contém TODOs nessas dependências. Pacientes não deve ser implementado com `db = null`, autenticação incompleta ou respostas de erro locais. Finalizar e validar a fundação antes de montar `/api/patients`.
