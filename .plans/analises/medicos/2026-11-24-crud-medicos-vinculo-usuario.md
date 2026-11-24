# Análise de Implementação: CRUD de médicos e vínculo opcional com usuário

### 1. Objetivo

Detalhar a execução do **Passo 6 — Implementar Médicos e vínculo opcional com usuário** do plano `.plans/2026-11-24-mvp-clinica-medica.md`.

O resultado esperado é uma API REST autenticada capaz de:

- criar, listar, detalhar, atualizar e excluir médicos;
- exigir especialidade existente em toda criação ou troca de especialidade;
- normalizar e garantir CRM único sob concorrência;
- filtrar médicos por nome, CRM e `specialtyId`, com limite;
- enriquecer as respostas com um resumo da especialidade;
- vincular ou desvincular opcionalmente um médico de um perfil interno com role `doctor`;
- manter `doctors/{doctorId}.userId` e `users/{userId}.doctorId` consistentes na mesma transação;
- bloquear exclusão quando houver consulta ou usuário vinculado;
- seguir os envelopes e erros definidos nos passos anteriores.

Esta análise cobre somente backend. Página, formulário, service HTTP e seletor de especialidade no frontend pertencem ao Passo 10 do plano.

### 2. Contexto atual

Médicos é uma funcionalidade nova. Não existem `DoctorRepository.js`, `DoctorService.js`, `DoctorController.js` ou `routes/doctors.js`, tampouco testes desse domínio.

O código funcional continua no estado de template:

- `src/config/firebase.js` exporta `db` e `auth` como `null`;
- autenticação, erro global e rotas ainda são TODOs;
- as camadas de usuário estão provisórias e não manipulam `doctorId` com segurança;
- especialidades ainda não foram implementadas no código;
- não há coleção `appointments`, mas o Passo 7 a criará e dependerá de médicos.

Portanto, a implementação depende da execução real dos Passos 1–4, embora as análises existentes já definam os contratos esperados:

1. `AppError`, `asyncHandler`, envelopes e aplicação Express testável, conforme a análise de infraestrutura HTTP.
2. `authMiddleware`, `authorize`, `users/{uid}` e `UserRepository`, conforme a análise de autenticação.
3. `specialties`, unicidade técnica e validação transacional de referências, conforme a análise de Especialidades.

O plano define o documento principal:

```json
{
  "crm": "CRM exibido",
  "normalizedCrm": "CRMNORMALIZADO",
  "name": "Nome do médico",
  "normalizedName": "nome do medico",
  "specialtyId": "specialty-id",
  "phone": "telefone",
  "email": "medico@clinica.example",
  "userId": "uid-opcional",
  "createdAt": "Firestore Timestamp",
  "updatedAt": "Firestore Timestamp"
}
```

`normalizedCrm` e `normalizedName` não aparecem na tabela resumida do plano, mas são metadados técnicos necessários para unicidade, ordenação e filtros. Eles não precisam ser expostos na API.

### 3. Solução proposta

#### 3.1 Fluxo em camadas

Preservar `route -> controller -> service -> repositories -> Firestore`:

- routes declaram caminhos, autenticação e autorização;
- controller traduz HTTP e envelopes de sucesso;
- `DoctorService` valida DTOs, normaliza valores e coordena repositories;
- `DoctorRepository` concentra transações dos documentos `doctors`, `users`, `specialties`, `uniqueKeys` e consultas de referência;
- `SpecialtyRepository` fornece leitura em lote para enriquecer respostas, sem duplicar acesso Firestore no controller.

O vínculo bidirecional precisa ser alterado no mesmo callback transacional. Por isso, mesmo utilizando `UserRepository` para leituras usuais, a transação de vínculo deve ficar encapsulada no `DoctorRepository` ou em um método repository dedicado que receba todas as referências. Dividir as duas escritas entre services/repositories independentes eliminaria a atomicidade.

#### 3.2 Normalização e unicidade do CRM

O plano exige CRM único, mas deixa a UF em aberto. Para não assumir um cadastro nacional incorreto, o contrato mínimo recomendado é:

- receber `crm` como string única, já incluindo UF quando aplicável, por exemplo `CRM-SP 123456`;
- limpar espaços externos e repetidos para exibição;
- produzir `normalizedCrm` em maiúsculas, removendo espaços e pontuação;
- exigir caracteres alfanuméricos e comprimento técnico conservador;
- reservar `uniqueKeys/doctor_crm_<base64url(normalizedCrm)>` na mesma transação do médico.

Assim `CRM-SP 123456` e `crm sp 123.456` colidem. A validação oficial por conselho/UF permanece pendente; não inventar dígito verificador nacional.

#### 3.3 Nome, telefone e email

- `name`: obrigatório, trim, espaços compactados, entre 2 e 150 caracteres; `normalizedName` sem acentos e em minúsculas para ordenação/filtro por prefixo.
- `phone`: obrigatório e não vazio. Normalizar para dígitos, preservando opcionalmente `+` quando a política internacional for definida; validar quantidade conservadora de dígitos.
- `email`: obrigatório, trim, minúsculas e formato sintático válido. O plano não exige email único entre médicos, portanto não criar constraint não solicitada.

#### 3.4 Integridade da especialidade

Criação e alteração de `specialtyId` devem ler `specialties/{specialtyId}` dentro da mesma transação que grava o médico. Isso cumpre o contrato da análise de Especialidades: uma exclusão concorrente modifica o documento lido e força retry; no retry, a criação/alteração falha com `SPECIALTY_NOT_FOUND`.

O frontend nunca envia o objeto de especialidade completo. A persistência mantém somente `specialtyId`; as respostas recebem:

```json
{
  "specialty": { "id": "...", "name": "Cardiologia" }
}
```

Para listas, buscar as especialidades distintas em lote e fazer o join em memória, evitando uma leitura sequencial por médico.

#### 3.5 Vínculo opcional e bidirecional

Adotar endpoint explícito:

```text
PATCH /api/doctors/:id/user-link
body: { "userId": "uid" }       // vincular ou trocar
body: { "userId": null }        // desvincular
```

Não aceitar `userId` no PATCH genérico. O plano permite `userId?` no POST; ele pode ser aceito na criação desde que a criação do médico, reserva do CRM e atualização do usuário ocorram na mesma transação. Como alternativa mais simples, criar médico sem vínculo e chamar o endpoint explícito; a recomendação é suportar o payload previsto no plano e reutilizar internamente as mesmas validações transacionais.

Para vincular:

1. ler médico e usuário alvo na transação;
2. exigir `user.role === 'doctor'`;
3. exigir que `user.doctorId` esteja vazio ou seja o próprio médico;
4. se o médico já possui outro `userId`, ler esse usuário e limpar somente se o vínculo recíproco for o esperado;
5. atualizar `doctor.userId` e `user.doctorId` juntos;
6. atualizar timestamps em ambos.

Para desvincular, ler médico e usuário atual, verificar reciprocidade e remover ambos os campos com `FieldValue.delete()`. Estado inconsistente deve retornar `409 USER_DOCTOR_LINK_INCONSISTENT`, não ser sobrescrito silenciosamente.

A unicidade de `userId` decorre do próprio `users/{uid}.doctorId`: duas transações concorrentes leem o mesmo usuário e uma delas será repetida após a escrita da outra, passando então a retornar conflito.

#### 3.6 CRUD, filtros e contratos HTTP

| Operação | Sucesso | Erros principais |
|---|---|---|
| `POST /api/doctors` | `201 { data }` | `400 VALIDATION_ERROR`, `404 SPECIALTY_NOT_FOUND`, `409 DOCTOR_CRM_ALREADY_EXISTS`, conflitos de vínculo |
| `GET /api/doctors` | `200 { data, count }` | `400 INVALID_FILTER/INVALID_LIMIT` |
| `GET /api/doctors/:id` | `200 { data }` | `404 DOCTOR_NOT_FOUND` |
| `PATCH /api/doctors/:id` | `200 { data }` | `400`, `404`, `409` |
| `PATCH /api/doctors/:id/user-link` | `200 { data }` | `400`, `404 USER_NOT_FOUND`, `409` |
| `DELETE /api/doctors/:id` | `204` | `404`, `409 DOCTOR_HAS_USER/DOCTOR_HAS_APPOINTMENTS` |

Listagem usa limite padrão 20 e máximo 100, ordenada por `normalizedName`. `name` e `crm` são filtros por prefixo normalizado; `specialtyId` é igualdade. Combinar filtros pode exigir índice composto, a registrar em `firestore.indexes.json` no Passo 8 conforme indicação do Emulator.

#### 3.7 Exclusão protegida e concorrência futura

Excluir em transação:

- ler médico;
- rejeitar se `userId` existir;
- consultar `appointments.where('doctorId', '==', id).limit(1)` e rejeitar qualquer histórico, inclusive cancelado;
- apagar médico e chave única do CRM juntos.

O Passo 7 deve criar consultas em transação que leia `doctors/{doctorId}`. Assim uma exclusão concorrente entra em conflito e a consulta não fica órfã. A coleção inexistente antes do Passo 7 resulta apenas em consulta vazia no Firestore.

### 4. Funções e componentes envolvidos

#### `normalizeDoctorInput` — proposto em `src/utils/doctor.js`

- **Entrada:** campos brutos de create/update.
- **Processamento:** trim, compactação, normalização de nome/CRM/email/telefone e limites.
- **Saída:** DTO persistível com `normalizedCrm` e `normalizedName`.
- **Integrações:** `DoctorService.create/update/findAll`.
- **Regra:** normalizar somente campos presentes no PATCH; não criar `undefined` no Firestore.

#### `buildDoctorCrmUniqueKey` — proposto em `DoctorRepository.js`

- **Entrada:** `normalizedCrm` validado.
- **Processamento:** base64url com prefixo `doctor_crm_`.
- **Saída:** ID determinístico para `uniqueKeys`.
- **Regra:** nunca usar CRM bruto em path.

#### `DoctorRepository.create` — proposto

- **Entrada:** médico normalizado, incluindo `userId?`.
- **Processamento:** transação lê especialidade, chave de CRM e usuário opcional; valida referências/vínculo; cria médico/chave e atualiza usuário.
- **Saída:** médico persistido, sem enriquecimento.
- **Integrações:** `doctors`, `specialties`, `uniqueKeys`, `users`.
- **Regras:** todas as leituras antes das escritas; nenhum efeito externo no callback.

#### `DoctorRepository.findAll` — proposto

- **Entrada:** `{ normalizedName?, normalizedCrm?, specialtyId?, limit }`.
- **Processamento:** compõe query, ordena e limita.
- **Saída:** médicos persistidos sem especialidade expandida.
- **Regra:** repository não interpreta `req.query`.

#### `DoctorRepository.findById` — proposto

- **Entrada:** ID.
- **Processamento:** lê `doctors/{id}`.
- **Saída:** médico ou `null`.
- **Regra:** ausência vira 404 no service.

#### `DoctorRepository.update` — proposto

- **Entrada:** ID e whitelist normalizada sem `userId`.
- **Processamento:** transação lê médico; se CRM mudar, troca chave única; se especialidade mudar, lê e valida nova especialidade; atualiza somente campos permitidos.
- **Saída:** médico atualizado.
- **Regra:** preservar `createdAt`, `userId` e campos não enviados.

#### `DoctorRepository.updateUserLink` — proposto

- **Entrada:** `doctorId`, `userId|null`.
- **Processamento:** transação lê médico, usuário atual e alvo quando aplicável, verifica role/unicidade/reciprocidade e atualiza ambos os documentos.
- **Saída:** médico atualizado.
- **Integrações:** `doctors`, `users`.
- **Regra:** operação idempotente quando o vínculo solicitado já existe corretamente.

#### `DoctorRepository.deleteIfUnused` — proposto

- **Entrada:** ID.
- **Processamento:** transação verifica existência, ausência de `userId`, ausência de consultas, apaga médico e chave CRM.
- **Saída:** `undefined`.
- **Regra:** nenhuma exclusão em cascata; qualquer consulta histórica bloqueia.

#### `SpecialtyRepository.findByIds` — método proposto a adicionar

- **Entrada:** IDs distintos, no máximo o limite da listagem.
- **Processamento:** usa `db.getAll(...refs)` ou lotes compatíveis com o SDK.
- **Saída:** mapa `id -> { id, name }`.
- **Integrações:** `DoctorService.enrichWithSpecialties`.
- **Regra:** não retornar `normalizedName` ao cliente; ausência inesperada indica inconsistência e deve falhar de forma explícita.

#### `UserRepository.findById` — existente, a reutilizar/modificar

- **Entrada:** UID.
- **Processamento:** lê perfil completo, incluindo `role` e `doctorId`.
- **Saída:** usuário ou `null`.
- **Integrações:** consultas administrativas; transação de vínculo acessa a referência via DoctorRepository.
- **Regra:** não permitir que atualização genérica de usuário altere `doctorId`; o vínculo pertence ao caso de uso de médicos.

#### Métodos do `DoctorService` — propostos

- **`create(data)`:** whitelist, validação/normalização, delegação transacional e enriquecimento.
- **`findAll(query)`:** valida filtros/limite, consulta e enriquece em lote.
- **`findById(id)`:** 404 quando ausente e join de especialidade.
- **`update(id, data)`:** rejeita body vazio/desconhecido e `userId`; normaliza somente campos presentes.
- **`updateUserLink(id, data)`:** exige corpo exatamente `{ userId }`, string não vazia ou `null`.
- **`delete(id)`:** chama exclusão protegida.

O service recebe repositories por construtor para testes e não conhece `req`/`res`.

#### Métodos do `DoctorController` — propostos

- **Métodos:** `create`, `findAll`, `findById`, `update`, `updateUserLink`, `delete`.
- **Entrada:** `req.body`, `req.query`, `req.params.id`.
- **Saída:** `201`, `200` com envelope ou `204`.
- **Regra:** não capturar `AppError`; `asyncHandler` encaminha falhas.

#### `doctorsRouter` — proposto em `src/routes/doctors.js`

- **Responsabilidade:** mapear os seis endpoints.
- **Integrações:** `authMiddleware`, `authorize`, `asyncHandler`, controller.
- **Regra:** declarar `/:id/user-link` antes de `/:id` por clareza e usar PATCH.

### 5. Arquivos envolvidos

| Classificação | Caminho | Situação atual | Alteração/responsabilidade | Etapa |
|---|---|---|---|---|
| CRIAR | `backend/functions/src/repositories/DoctorRepository.js` | Não existe | Queries, serialização, CRM e transações de referência/vínculo | 2, 5–7 |
| CRIAR | `backend/functions/src/services/DoctorService.js` | Não existe | DTOs, validações, filtros, regras e enriquecimento | 3, 5–7 |
| CRIAR | `backend/functions/src/controllers/DoctorController.js` | Não existe | Tradução HTTP e envelopes | 4 |
| CRIAR | `backend/functions/src/routes/doctors.js` | Não existe | Endpoints autenticados do domínio | 4 |
| CRIAR | `backend/functions/src/utils/doctor.js` | Não existe | Normalizações e validações puras | 1 |
| MODIFICAR | `backend/functions/src/repositories/SpecialtyRepository.js` | Proposto no Passo 4, ainda inexistente | Adicionar leitura em lote para respostas de médicos | 3 |
| MODIFICAR | `backend/functions/src/repositories/UserRepository.js` | Existe como TODO | Preservar/ler `doctorId`; impedir alteração genérica do vínculo | 5 |
| MODIFICAR | `backend/functions/src/services/UserService.js` | Existe como TODO | Excluir `doctorId` da atualização genérica e delegar vínculo ao fluxo de médicos | 5 |
| MODIFICAR | `backend/functions/src/routes/index.js` | Existe, incompleto | Montar `doctorsRouter` em `/doctors` após autenticação | 4 |
| CRIAR | `backend/functions/tests/unit/services/DoctorService.test.js` | Não existe | Regras sem Firestore | 8 |
| CRIAR | `backend/functions/tests/integration/doctors.test.js` | Não existe | API, transações, filtros e concorrência no Emulator | 8 |
| REUTILIZAR | `backend/functions/src/config/firebase.js` | Incompleto; dependência do Passo 1 | Fornecer `db` | 2–8 |
| REUTILIZAR | `backend/functions/src/errors/AppError.js` | Proposto no Passo 2 | Erros 400/404/409 estáveis | 1–8 |
| REUTILIZAR | `backend/functions/src/utils/asyncHandler.js` | Proposto no Passo 2 | Encaminhar rejeições async | 4 |
| REUTILIZAR | `backend/functions/src/middlewares/auth.js` | Depende do Passo 3 | Exigir perfil interno | 4 |
| REUTILIZAR | `backend/functions/src/middlewares/authorize.js` | Proposto no Passo 3 | Declarar papéis permitidos | 4 |

Não modificar frontend neste passo. `AppointmentRepository` também não deve ser criado antecipadamente; basta consultar a coleção técnica futura para proteger a exclusão.

### 6. Diagrama de implementação

```mermaid
sequenceDiagram
    actor UI as Cliente autenticado
    participant RT as doctorsRouter
    participant CT as DoctorController
    participant SV as DoctorService
    participant DR as DoctorRepository
    participant SR as SpecialtyRepository
    participant FS as Firestore

    UI->>RT: POST /api/doctors
    RT->>CT: auth + role válidos
    CT->>SV: create(body)
    SV->>SV: validar e normalizar DTO
    SV->>DR: create(doctor)
    DR->>FS: transação
    FS->>FS: ler specialty + CRM key + user opcional
    FS->>FS: criar doctor + CRM key + atualizar user
    FS-->>DR: commit
    DR-->>SV: doctor
    SV->>SR: findByIds([specialtyId])
    SR-->>SV: resumo specialty
    SV-->>CT: doctor enriquecido
    CT-->>UI: 201 { data }
```

```mermaid
flowchart TD
    LINK[PATCH doctor/id/user-link] --> READ[Transação lê doctor]
    READ --> TARGET{userId é null?}
    TARGET -->|sim| OLD[Ler usuário atual]
    TARGET -->|não| NEW[Ler usuário alvo]
    NEW --> ROLE{role doctor?}
    ROLE -->|não| EROLE[409 USER_ROLE_NOT_DOCTOR]
    ROLE -->|sim| FREE{user.doctorId livre ou igual?}
    FREE -->|não| EINUSE[409 USER_ALREADY_LINKED]
    FREE -->|sim| OLD2[Ler usuário anterior se houver]
    OLD --> CONSISTENCY{Vínculo recíproco?}
    OLD2 --> CONSISTENCY
    CONSISTENCY -->|não| EINC[409 LINK_INCONSISTENT]
    CONSISTENCY -->|sim| WRITE[Atualizar doctor e users atomicamente]
    WRITE --> OK[200 médico enriquecido]
```

### 7. Passo a passo de implementação

Os blocos abaixo são exemplos para a futura implementação e não foram aplicados ao projeto.

#### Passo 1 — Criar normalizadores e validadores do domínio

**Arquivo:** novo `backend/functions/src/utils/doctor.js`.

Centralizar nome, CRM, email e telefone. Não duplicar regras nas camadas HTTP/persistência.

```js
const { AppError } = require('../errors/AppError');

function normalizeCrm(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'CRM é obrigatório.', { field: 'crm' });
  }
  const crm = value.trim().replace(/\s+/g, ' ');
  const normalizedCrm = crm.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();

  if (normalizedCrm.length < 4 || normalizedCrm.length > 30) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CRM inválido.', { field: 'crm' });
  }
  return { crm, normalizedCrm };
}
```

Adicionar `normalizeDoctorName`, `normalizeEmail` e `normalizePhone`, todos puros e testáveis. Não validar um padrão oficial de CRM sem a decisão sobre UF.

#### Passo 2 — Criar o repository e o mapeamento Firestore

**Arquivo:** novo `backend/functions/src/repositories/DoctorRepository.js`.

Inicializar referências e serializar timestamps em ISO. O repository retorna `specialtyId`/`userId`, sem fazer join.

```js
const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');

function toDoctor(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  return {
    id: snapshot.id,
    crm: data.crm,
    name: data.name,
    specialtyId: data.specialtyId,
    phone: data.phone,
    email: data.email,
    userId: data.userId ?? null,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
  };
}

class DoctorRepository {
  constructor() {
    this.doctors = db.collection('doctors');
    this.specialties = db.collection('specialties');
    this.users = db.collection('users');
    this.uniqueKeys = db.collection('uniqueKeys');
    this.appointments = db.collection('appointments');
  }
}
```

Não envolver falhas em `new Error(error.message)`, pois isso perde o código do `AppError`.

#### Passo 3 — Implementar o service e o enriquecimento por especialidade

**Arquivos:** novos `DoctorService.js`; adicionar `SpecialtyRepository.findByIds`.

Usar injeção por construtor e buscar especialidades distintas em lote.

```js
class DoctorService {
  constructor(doctorRepository, specialtyRepository) {
    this.doctors = doctorRepository ?? new DoctorRepository();
    this.specialties = specialtyRepository ?? new SpecialtyRepository();
  }

  async enrich(doctors) {
    const ids = [...new Set(doctors.map((doctor) => doctor.specialtyId))];
    const specialtyMap = await this.specialties.findByIds(ids);
    return doctors.map((doctor) => ({
      ...doctor,
      specialty: specialtyMap.get(doctor.specialtyId),
    }));
  }
}
```

Se uma especialidade estiver ausente, lançar `500 DATA_INTEGRITY_ERROR` e registrar somente IDs técnicos; não retornar médico com relação silenciosamente nula.

#### Passo 4 — Criar controller, rotas e montagem protegida

**Arquivos:** novos `DoctorController.js`, `routes/doctors.js`; modificar `routes/index.js`.

```js
const doctorsRouter = Router();
const controller = new DoctorController();

doctorsRouter.post('/', asyncHandler(controller.create.bind(controller)));
doctorsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));
doctorsRouter.patch('/:id/user-link', asyncHandler(controller.updateUserLink.bind(controller)));
doctorsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));
doctorsRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
doctorsRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

router.use(
  '/doctors',
  authMiddleware,
  authorize('receptionist', 'doctor'),
  doctorsRouter,
);
```

O controller devolve `{ data }`, `{ data, count }` e 204; não contém validação de CRM, vínculo ou especialidade.

#### Passo 5 — Implementar criação atômica com especialidade, CRM e usuário opcional

**Arquivo:** `DoctorRepository.js`.

Todas as leituras precisam preceder escritas na transação.

```js
async create(data) {
  const doctorRef = this.doctors.doc();
  const specialtyRef = this.specialties.doc(data.specialtyId);
  const crmRef = this.uniqueKeys.doc(buildDoctorCrmUniqueKey(data.normalizedCrm));
  const userRef = data.userId ? this.users.doc(data.userId) : null;

  await db.runTransaction(async (transaction) => {
    const [specialty, crmKey, user] = await Promise.all([
      transaction.get(specialtyRef),
      transaction.get(crmRef),
      userRef ? transaction.get(userRef) : Promise.resolve(null),
    ]);

    if (!specialty.exists) throw specialtyNotFound();
    if (crmKey.exists) throw crmAlreadyExists();
    if (user && !user.exists) throw userNotFound();
    if (user && user.data().role !== 'doctor') throw userRoleNotDoctor();
    if (user?.data().doctorId) throw userAlreadyLinked();

    const now = FieldValue.serverTimestamp();
    transaction.create(doctorRef, { ...data, createdAt: now, updatedAt: now });
    transaction.create(crmRef, {
      type: 'doctorCrm', value: data.normalizedCrm, resourceId: doctorRef.id,
    });
    if (userRef) transaction.update(userRef, { doctorId: doctorRef.id, updatedAt: now });
  });

  return this.findById(doctorRef.id);
}
```

Confirmar no Emulator o uso de leituras paralelas na transação; se a SDK exigir sequência, manter a regra “todas as leituras antes das escritas”.

#### Passo 6 — Implementar update e troca de CRM/especialidade

**Arquivos:** `DoctorService.js`, `DoctorRepository.js`.

O service aceita somente `crm`, `name`, `specialtyId`, `phone` e `email`. `userId` é rejeitado e tratado no endpoint próprio.

```js
async update(id, changes) {
  const doctorRef = this.doctors.doc(id);

  await db.runTransaction(async (transaction) => {
    const doctor = await transaction.get(doctorRef);
    if (!doctor.exists) throw doctorNotFound();

    // Se specialtyId mudou, ler a nova especialidade.
    // Se normalizedCrm mudou, ler a nova uniqueKey.
    // Fazer todas essas leituras antes de update/create/delete.
    // Atualizar doctor; trocar uniqueKeys do CRM na mesma transação.
  });

  return this.findById(id);
}
```

Quando CRM normalizado não mudar, atualizar apenas a apresentação se necessário. Quando a especialidade for igual, evitar leitura/escrita desnecessária sem enfraquecer a validação de create.

#### Passo 7 — Implementar vínculo, filtros e exclusão protegida

**Arquivos:** `DoctorService.js`, `DoctorRepository.js`.

Vínculo deve usar `FieldValue.delete()` nos dois lados ao desvincular:

```js
transaction.update(doctorRef, {
  userId: FieldValue.delete(),
  updatedAt: FieldValue.serverTimestamp(),
});
transaction.update(currentUserRef, {
  doctorId: FieldValue.delete(),
  updatedAt: FieldValue.serverTimestamp(),
});
```

Listagem deve compor filtros validados e sempre limitar:

```js
let query = this.doctors.orderBy('normalizedName').limit(limit);
if (specialtyId) query = query.where('specialtyId', '==', specialtyId);
if (namePrefix) query = query.startAt(namePrefix).endAt(`${namePrefix}\uf8ff`);
```

O Firestore impõe restrições de combinação entre igualdade, range e `orderBy`. Não prometer combinação livre de `name` e `crm`: definir precedência ou rejeitar os dois juntos com `400 INVALID_FILTER_COMBINATION`; recomendação: rejeitar, pois ambos são filtros de prefixo/range.

Estrutura da exclusão:

```js
const appointmentQuery = this.appointments.where('doctorId', '==', id).limit(1);
const appointments = await transaction.get(appointmentQuery);
if (!appointments.empty) throw doctorHasAppointments();
if (doctor.data().userId) throw doctorHasUser();

transaction.delete(crmUniqueRef);
transaction.delete(doctorRef);
```

Validar `transaction.get(query)` no Emulator/Admin SDK 12. Se indisponível, adotar contador técnico transacional com o Passo 7; não mover o check para fora da transação silenciosamente.

#### Passo 8 — Criar testes unitários, integração e concorrência

**Arquivos:** novos `DoctorService.test.js` e `doctors.test.js`.

```js
test('não vincula perfil que não possui role doctor', async () => {
  const repository = {
    updateUserLink: async () => {
      throw new AppError(409, 'USER_ROLE_NOT_DOCTOR', 'O usuário não é médico.');
    },
  };
  const service = new DoctorService(repository, fakeSpecialties);

  await assert.rejects(
    () => service.updateUserLink('doctor-1', { userId: 'receptionist-1' }),
    (error) => error.code === 'USER_ROLE_NOT_DOCTOR',
  );
});
```

No Emulator, executar duas tentativas simultâneas de criar o mesmo CRM e duas tentativas de vincular o mesmo usuário. Confirmar um único sucesso e ausência de documentos/chaves parciais.

### 8. Regras e cuidados

- Todas as rotas exigem perfil interno válido; até nova matriz, `receptionist` e `doctor` têm o mesmo acesso conforme o plano.
- Rejeitar campos desconhecidos. Cliente não envia `normalizedCrm`, `normalizedName`, timestamps ou objetos expandidos.
- `userId` só entra no create previsto pelo plano ou no endpoint `/user-link`; nunca no PATCH genérico.
- Um perfil só pode vincular-se a um médico e vice-versa.
- Somente usuário com role `doctor` pode ser vinculado. Não alterar automaticamente a role.
- Vínculo/desvínculo/troca atualiza os dois documentos na mesma transação e valida reciprocidade.
- A autenticação de uma requisição já iniciada pode carregar `doctorId` anterior enquanto o vínculo é trocado; o próximo token/request carrega o perfil atualizado do Firestore. Não usar custom claim como fonte desse vínculo.
- Especialidade deve ser lida dentro das transações de create/troca; validação prévia isolada é insuficiente.
- CRM usa chave técnica transacional; query prévia não garante unicidade concorrente.
- Email não é automaticamente igual ao email do login vinculado. O plano não impõe essa regra; não criar sincronização implícita.
- Não excluir médico com usuário ou qualquer consulta histórica, inclusive cancelada. Não realizar cascade.
- Callbacks de transação podem repetir; não fazer logs de auditoria externos, emails ou outros efeitos não idempotentes dentro deles.
- Usar timestamps do servidor e preservar `createdAt`.
- Limitar listagens. Enriquecimento deve buscar especialidades distintas em lote, não N+1 sequencial.
- Registrar índices solicitados pelo Emulator no Passo 8 do plano; não inventar todos antecipadamente.
- Não expor `normalizedCrm`, `normalizedName` ou conteúdo integral do usuário vinculado na resposta.

### 9. Validação da solução

#### Testes unitários do service/utilitários

1. CRM é limpo/normalizado; equivalentes convergem para a mesma chave.
2. CRM ausente, vazio, curto/longo ou sem alfanuméricos retorna 400.
3. Nome, telefone e email obrigatórios são validados e normalizados.
4. Create/update rejeitam campos desconhecidos; update rejeita body vazio e `userId`.
5. Limite padrão/máximo e combinações de filtros são validados.
6. `findById` converte `null` em `404 DOCTOR_NOT_FOUND`.
7. Enriquecimento em lote remove duplicatas de IDs e detecta especialidade ausente.
8. `/user-link` aceita string não vazia ou `null` e rejeita outros formatos.

#### Testes de integração Firestore/Emulator

1. Create grava médico, CRM key e vínculo opcional atomicamente.
2. Especialidade inexistente retorna 404 sem documentos parciais.
3. Dois creates concorrentes com CRM equivalente produzem um sucesso e um 409.
4. Troca de CRM reserva nova chave e libera antiga na mesma transação.
5. Troca de especialidade concorrente com exclusão não cria referência órfã.
6. Usuário inexistente ou com role diferente de `doctor` não vincula.
7. Dois médicos concorrendo pelo mesmo usuário produzem um vínculo consistente.
8. Vincular, trocar, repetir o mesmo vínculo e desvincular mantêm os dois lados simétricos.
9. Estado previamente inconsistente retorna 409 e não sobrescreve dados.
10. Exclusão livre remove médico/chave; com usuário ou consulta retorna 409 e preserva tudo.
11. Listagem ordena, limita e filtra pelos contratos documentados.

#### Testes HTTP

1. Sem token retorna 401; sem perfil/papel retorna 403.
2. POST retorna 201 `{ data }`; GET list retorna `{ data, count }`.
3. GET/PATCH/link retornam 200; DELETE retorna 204 sem corpo.
4. Validação retorna 400; referências ausentes 404; CRM/vínculos/referências bloqueadoras 409.
5. Resposta contém resumo de especialidade e somente `userId`, não o perfil/credenciais do usuário.
6. Erros seguem `{ error: { code, message, details? } }`, sem stack ou dados pessoais desnecessários.

#### Critérios de conclusão

- Seis endpoints estão montados sob `/api/doctors` e protegidos.
- CRM é normalizado e único sob concorrência.
- Todo médico referencia especialidade existente.
- Listas são limitadas, filtráveis e enriquecidas sem N+1 sequencial.
- Vínculo opcional é único, bidirecional, atômico e restrito a role `doctor`.
- Exclusão não deixa consulta, perfil ou chave técnica inconsistente.
- Testes cobrem sucesso, validação, concorrência, integridade e contratos HTTP.

### 10. Referências e pendências

#### Referências

- Plano: `.plans/2026-11-24-mvp-clinica-medica.md`, especialmente Passo 6, modelo de médicos, contratos HTTP, validações e questões em aberto.
- Análise HTTP: `.plans/analises/backend-http/2026-11-24-infraestrutura-http-padrao-erros.md`.
- Análise de autenticação/usuário: `.plans/analises/autenticacao/2026-11-24-autenticacao-autorizacao-perfil-usuario.md`.
- Análise de especialidades: `.plans/analises/especialidades/2026-11-24-crud-especialidades.md`.
- Código atual inspecionado: configuração Firebase, router principal e camadas/middleware de usuários.

#### Pendências relevantes

1. **CRM e UF:** o plano recomenda `crmUf`, mas o contrato atual recebe apenas `crm`. Esta análise recomenda CRM textual incluindo UF e unicidade pelo valor normalizado. Confirmar se a API deve separar `crmNumber`/`crmUf` antes de implementar; isso altera payload, índice e migração futura.
2. **Validação do CRM:** não existe regra nacional única confirmada no projeto. A proposta valida estrutura mínima, não autenticidade no conselho.
3. **Permissão por papel:** o plano concede temporariamente acesso completo a ambos os papéis. Restringir médicos à própria ficha/agenda exigirá usar `req.user.doctorId` e uma matriz ainda não definida.
4. **Formato de telefone:** não foi definido se haverá apenas números brasileiros ou suporte internacional. A validação deve permanecer conservadora até confirmação.
5. **Transação com query:** confirmar `transaction.get(query)` no Emulator com `firebase-admin ^12.0.0`. Se houver limitação, coordenar contador técnico com Consultas; não degradar para check fora de transação.
6. **Combinação de filtros:** nome e CRM simultâneos exigem dois ranges, não suportados pela query proposta. A recomendação é rejeitar essa combinação; filtros por igualdade e um prefixo podem exigir índice composto.
7. **Dependências ainda não implementadas:** os Passos 1–4 existem apenas como plano/análises no estado atual. Médicos não deve ser implementado sobre `db = null`, autenticação incompleta ou especialidades inexistentes.
