# Análise de Implementação: CRUD de Especialidades

### 1. Objetivo

Detalhar a implementação do **Passo 4 — Implementar Especialidades** do plano do MVP da clínica médica.

O resultado esperado é uma API REST autenticada capaz de:

- criar especialidades com nome obrigatório e único;
- listar especialidades com filtro por prefixo do nome e limite controlado;
- obter uma especialidade pelo ID;
- alterar o nome sem quebrar a unicidade;
- excluir uma especialidade apenas quando nenhum médico a referencia;
- responder no envelope HTTP definido no Passo 2;
- preservar consistência sob requisições concorrentes no Firestore.

Esta análise é orientada somente ao backend. As telas e o service de frontend de Especialidades pertencem ao Passo 10 do plano.

### 2. Contexto atual

Especialidades é uma funcionalidade nova. Não existem arquivos `SpecialtyRepository.js`, `SpecialtyService.js`, `SpecialtyController.js` ou `routes/specialties.js`.

O backend atual é um template ainda incompleto:

- `src/routes/index.js` exporta um `Router`, mas não monta routers;
- as camadas existentes de usuário possuem apenas TODOs e demonstram a separação pretendida entre route, controller, service e repository;
- `src/config/firebase.js` ainda exporta `db` e `auth` nulos;
- `src/middlewares/auth.js` ainda não autentica;
- `src/middlewares/error.js` ainda não implementa o contrato de erros;
- não existe infraestrutura de testes.

Assim, Especialidades depende da execução real dos Passos 1, 2 e 3:

1. Firebase Admin e Firestore funcionais.
2. `app.js`, `AppError`, `asyncHandler`, 404 e error handler disponíveis.
3. `authMiddleware` validando token e perfil interno.

O plano define a coleção principal `specialties` com `id`, `name`, `normalizedName`, `createdAt` e `updatedAt`. Também define uma coleção técnica `uniqueKeys` para garantir unicidade sem condição de corrida.

### 3. Solução proposta

#### 3.1 Fluxo em camadas

Manter o padrão do projeto:

```text
HTTP request
  -> specialties routes
  -> authMiddleware
  -> SpecialtyController
  -> SpecialtyService
  -> SpecialtyRepository
  -> Firestore
```

- A rota define verbo/caminho e aplica wrappers/middlewares.
- O controller converte HTTP em parâmetros do caso de uso e formata status/envelope.
- O service valida entrada e concentra regras de negócio.
- O repository executa queries e transações Firestore.
- Erros conhecidos são `AppError`; o controller não cria respostas de erro locais.

#### 3.2 Normalização do nome

Definir uma única função `normalizeName` reutilizável:

1. exigir string;
2. aplicar `trim`;
3. trocar sequências de espaços por um espaço;
4. converter para minúsculas;
5. decompor Unicode com `NFD` e remover marcas diacríticas.

Exemplos:

- `" Cardiologia "` → nome exibido `"Cardiologia"`, normalizado `"cardiologia"`;
- `"Cárdio   Pediátrica"` → nome exibido `"Cárdio Pediátrica"`, normalizado `"cardio pediatrica"`.

O valor original limpo preserva acentos para exibição; `normalizedName` atende unicidade, ordenação e filtro.

#### 3.3 Unicidade transacional

Uma query `where('normalizedName', '==', value)` antes de gravar não é suficiente: duas requisições podem observar ausência e criar duplicados.

Usar `uniqueKeys/{deterministicKey}` na mesma transação do documento principal. A chave proposta pode ser `specialty_name_<base64url(normalizedName)>`; o documento guarda:

```json
{
  "type": "specialtyName",
  "value": "cardiologia",
  "resourceId": "id-da-especialidade"
}
```

O repository deve encapsular a construção da referência para evitar divergência entre create, update e delete.

- **Criação:** ler a chave; se existir, lançar conflito; criar especialidade e chave.
- **Renomeação:** ler documento, chave nova e chave antiga; se a nova pertencer a outro recurso, lançar conflito; atualizar documento, criar nova chave e apagar a antiga na mesma transação.
- **Exclusão:** ler especialidade e referências; apagar documento e chave na mesma transação.

#### 3.4 Integridade com médicos

O plano exige `409` quando houver médico vinculado. A consulta é feita em `doctors.where('specialtyId', '==', id).limit(1)`.

Para impedir corrida futura entre “excluir especialidade” e “criar médico”:

- a exclusão de especialidade deve executar a query de médicos e a exclusão em transação;
- o futuro Passo 6 deve criar/alterar médico em transação que leia o documento da especialidade antes de gravar o médico.

Assim, uma mudança concorrente no documento lido provoca retry/conflito transacional. Esse contrato deve ser registrado agora para o Passo 6.

#### 3.5 Listagem

`GET /api/specialties?name=&limit=` deve:

- usar `limit` padrão `20` e máximo `100`;
- ordenar por `normalizedName` ascendente;
- quando houver `name`, normalizá-lo e executar busca por prefixo com `startAt(prefix)` e `endAt(prefix + '\uf8ff')`;
- retornar `{ data: [...], count: N }`.

Busca por substring não é nativa no Firestore e está fora do MVP. O contrato deve documentar que `name` é prefixo normalizado.

#### 3.6 Contrato HTTP

| Operação | Sucesso | Erros principais |
|---|---|---|
| `POST /api/specialties` | `201 { data }` | `400 VALIDATION_ERROR`, `409 SPECIALTY_NAME_ALREADY_EXISTS` |
| `GET /api/specialties` | `200 { data, count }` | `400 INVALID_LIMIT` |
| `GET /api/specialties/:id` | `200 { data }` | `404 SPECIALTY_NOT_FOUND` |
| `PATCH /api/specialties/:id` | `200 { data }` | `400 VALIDATION_ERROR`, `404`, `409` |
| `DELETE /api/specialties/:id` | `204` sem corpo | `404`, `409 SPECIALTY_IN_USE` |

Todos os endpoints exigem usuário interno autenticado. A matriz fina entre recepcionista e médico continua sendo pendência do plano; até decisão contrária, ambos podem executar o CRUD.

### 4. Funções e componentes envolvidos

#### `normalizeSpecialtyName` — proposta em `src/utils/specialtyName.js`

- **Responsabilidade:** produzir nome de exibição limpo e chave normalizada.
- **Entrada:** valor recebido como `name`.
- **Processamento:** valida tipo, trim, compacta espaços, valida tamanho e remove diferenças de caixa/acentuação na versão normalizada.
- **Saída:** `{ name, normalizedName }`.
- **Integrações:** `SpecialtyService` em create, update e filtro.
- **Regras:** rejeitar vazio; sugestão de comprimento entre 2 e 100 caracteres após limpeza.

#### `buildSpecialtyUniqueKey` — proposta em `SpecialtyRepository.js`

- **Responsabilidade:** construir sempre o mesmo ID técnico para um nome normalizado.
- **Entrada:** `normalizedName` validado.
- **Processamento:** codifica em base64url e prefixa o tipo.
- **Saída:** string segura para ID de documento Firestore.
- **Integrações:** create, update e delete transacionais.
- **Regra:** não usar o nome puro como caminho, pois `/` alteraria a hierarquia do documento.

#### `SpecialtyRepository.create` — proposta

- **Entrada:** `{ name, normalizedName }`.
- **Processamento:** cria referência com ID automático; em transação verifica `uniqueKeys`, grava especialidade com timestamps do servidor e reserva chave.
- **Saída:** especialidade persistida e serializada.
- **Integrações:** Firestore `runTransaction`, `specialties`, `uniqueKeys`.
- **Regra:** conflito deve virar `AppError(409, 'SPECIALTY_NAME_ALREADY_EXISTS', ...)`.

#### `SpecialtyRepository.findAll` — proposta

- **Entrada:** `{ namePrefix?, limit }`.
- **Processamento:** ordena por `normalizedName`, aplica range de prefixo e limite.
- **Saída:** array de especialidades serializadas.
- **Integrações:** coleção `specialties`.
- **Regra:** repository recebe parâmetros já validados; não interpreta query HTTP.

#### `SpecialtyRepository.findById` — proposta

- **Entrada:** ID do documento.
- **Processamento:** executa `doc(id).get()`.
- **Saída:** especialidade serializada ou `null`.
- **Integrações:** coleção `specialties`.
- **Regra:** ausência não deve ser convertida em 404 no repository; isso pertence ao service.

#### `SpecialtyRepository.updateName` — proposta

- **Entrada:** `id`, `{ name, normalizedName }`.
- **Processamento:** transação lê especialidade e chaves; mantém chave quando normalização não muda; caso mude, reserva a nova, atualiza o documento e libera a anterior.
- **Saída:** registro atualizado.
- **Integrações:** `specialties`, `uniqueKeys`.
- **Regras:** preservar `createdAt`; atualizar somente `name`, `normalizedName`, `updatedAt`; impedir apropriação da chave de outro recurso.

#### `SpecialtyRepository.deleteIfUnused` — proposta

- **Entrada:** `id`.
- **Processamento:** transação lê especialidade, consulta um médico por `specialtyId`, retorna conflito quando usado e, caso livre, apaga especialidade/chave única.
- **Saída:** `undefined`.
- **Integrações:** `specialties`, `uniqueKeys`, `doctors`.
- **Regras:** não realizar cascade; a verificação deve preceder qualquer escrita na transação.

#### `SpecialtyService.create` — proposta

- **Entrada:** body bruto.
- **Processamento:** rejeita campos não permitidos ou seleciona whitelist explícita; normaliza/valida `name`; chama repository.
- **Saída:** especialidade criada.
- **Integrações:** utilitário de nome e repository.
- **Regra:** timestamps/IDs enviados pelo cliente são ignorados ou rejeitados; recomendação: rejeitar para detectar uso incorreto da API.

#### `SpecialtyService.findAll` — proposta

- **Entrada:** query `{ name?, limit? }`.
- **Processamento:** valida limite inteiro; normaliza prefixo se informado; chama repository.
- **Saída:** `{ data, count }` ou array para o controller envelopar. Recomenda-se service retornar array e controller criar envelope HTTP.
- **Integrações:** repository.

#### `SpecialtyService.findById` — proposta

- **Entrada:** ID.
- **Processamento:** valida ID não vazio, consulta repository e lança 404 se `null`.
- **Saída:** especialidade.
- **Integrações:** repository, `AppError`.

#### `SpecialtyService.update` — proposta

- **Entrada:** ID e body parcial.
- **Processamento:** permite somente `name`; rejeita body vazio/campos desconhecidos; normaliza; delega atualização transacional.
- **Saída:** especialidade atualizada.
- **Integrações:** repository.
- **Regra:** enviar o mesmo nome limpo pode ser tratado como atualização idempotente, atualizando apenas `updatedAt` ou retornando o estado atual; recomendação: retornar o estado atual sem escrita desnecessária quando nome e normalização forem idênticos.

#### `SpecialtyService.delete` — proposta

- **Entrada:** ID.
- **Processamento:** valida ID e chama `deleteIfUnused`.
- **Saída:** nenhuma.
- **Integrações:** repository.
- **Regra:** ausência gera 404; referência médica gera 409.

#### Métodos do `SpecialtyController` — proposta

- **Métodos:** `create`, `findAll`, `findById`, `update`, `delete`.
- **Entrada:** `req.body`, `req.query`, `req.params.id`.
- **Processamento:** somente extrair dados, chamar service e escolher status/envelope.
- **Saída:** `201`, `200` ou `204`.
- **Integrações:** `SpecialtyService`.
- **Regra:** não capturar erro para convertê-lo localmente; `asyncHandler` encaminha ao middleware global.

#### `specialtiesRouter` — proposta em `src/routes/specialties.js`

- **Responsabilidade:** mapear métodos HTTP ao controller.
- **Entrada:** requisições em `/api/specialties`.
- **Processamento:** aplicar autenticação conforme estratégia definida no Passo 3 e envolver handlers assíncronos.
- **Saída:** delegação ao controller.
- **Integrações:** `authMiddleware`, `asyncHandler`, controller.
- **Regra:** declarar `/` antes de `/:id` por clareza, embora não haja rota literal conflitante neste conjunto.

### 5. Arquivos envolvidos

| Classificação | Caminho | Situação atual | Alteração/responsabilidade | Etapa |
|---|---|---|---|---|
| CRIAR | `backend/functions/src/repositories/SpecialtyRepository.js` | Não existe | Queries, serialização e transações de especialidade/unicidade | 2, 5–6 |
| CRIAR | `backend/functions/src/services/SpecialtyService.js` | Não existe | Validações e regras de negócio | 3, 5–6 |
| CRIAR | `backend/functions/src/controllers/SpecialtyController.js` | Não existe | Tradução HTTP e envelopes de sucesso | 4 |
| CRIAR | `backend/functions/src/routes/specialties.js` | Não existe | Endpoints REST autenticados | 4 |
| CRIAR | `backend/functions/src/utils/specialtyName.js` | Não existe | Limpeza/normalização única de nome | 1 |
| MODIFICAR | `backend/functions/src/routes/index.js` | Existe, incompleto | Montar `specialtiesRouter` em `/specialties` | 4 |
| CRIAR | `backend/functions/tests/unit/services/SpecialtyService.test.js` | Não existe | Testar regras sem Firestore | 7 |
| CRIAR | `backend/functions/tests/integration/specialties.test.js` | Não existe | Testar API/transações no Emulator | 7 |
| REUTILIZAR | `backend/functions/src/config/firebase.js` | Existe, depende do Passo 1 | Fornecer `db` funcional | 2 |
| REUTILIZAR | `backend/functions/src/errors/AppError.js` | Proposto no Passo 2 | Erros estáveis 400/404/409 | 2–6 |
| REUTILIZAR | `backend/functions/src/utils/asyncHandler.js` | Proposto no Passo 2 | Encaminhar rejeições async | 4 |
| REUTILIZAR | `backend/functions/src/middlewares/auth.js` | Existe, depende do Passo 3 | Proteger endpoints | 4 |
| REUTILIZAR | `backend/functions/src/middlewares/error.js` | Existe, depende do Passo 2 | Formatar erros | 2–7 |

Não é necessário modificar arquivos de usuário nem implementar `DoctorRepository` neste passo.

### 6. Diagrama de implementação

```mermaid
sequenceDiagram
    actor UI as Frontend autenticado
    participant RT as specialtiesRouter
    participant AU as authMiddleware
    participant CT as SpecialtyController
    participant SV as SpecialtyService
    participant RP as SpecialtyRepository
    participant FS as Firestore
    participant EH as errorMiddleware

    UI->>RT: POST /api/specialties { name }
    RT->>AU: Bearer token
    AU-->>RT: req.user válido
    RT->>CT: create(req, res)
    CT->>SV: create(req.body)
    SV->>SV: validar e normalizar nome
    SV->>RP: create({ name, normalizedName })
    RP->>FS: transação specialties + uniqueKeys
    alt nome livre
        FS-->>RP: commit
        RP-->>SV: especialidade
        SV-->>CT: especialidade
        CT-->>UI: 201 { data }
    else nome reservado
        RP-->>EH: AppError 409
        EH-->>UI: SPECIALTY_NAME_ALREADY_EXISTS
    end
```

```mermaid
flowchart TD
    DELETE[DELETE /api/specialties/:id] --> AUTH[Autenticar]
    AUTH --> SERVICE[SpecialtyService.delete]
    SERVICE --> TX[Transação Firestore]
    TX --> EXISTS{Especialidade existe?}
    EXISTS -->|não| E404[404 SPECIALTY_NOT_FOUND]
    EXISTS -->|sim| DOCTORS{Existe doctor com specialtyId?}
    DOCTORS -->|sim| E409[409 SPECIALTY_IN_USE]
    DOCTORS -->|não| REMOVE[Excluir specialty + uniqueKey]
    REMOVE --> OK[204 sem corpo]
```

### 7. Passo a passo de implementação

Os blocos são exemplos propostos para orientar a futura implementação. Eles não foram aplicados ao projeto.

#### Passo 1 — Criar a normalização e validação do nome

**Arquivo:** novo `backend/functions/src/utils/specialtyName.js`.

Centralizar limpeza, limites e normalização. Não duplicar regex no controller, service e repository.

```js
const { AppError } = require('../errors/AppError');

function normalizeSpecialtyName(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'O nome da especialidade é obrigatório.');
  }

  const name = value.trim().replace(/\s+/g, ' ');

  if (name.length < 2 || name.length > 100) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'O nome deve possuir entre 2 e 100 caracteres.',
      { field: 'name' },
    );
  }

  const normalizedName = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

  return { name, normalizedName };
}

module.exports = { normalizeSpecialtyName };
```

Testar nomes vazios, espaços repetidos, acentos, caixa e limites.

#### Passo 2 — Implementar o repository e o mapeamento Firestore

**Arquivo:** novo `backend/functions/src/repositories/SpecialtyRepository.js`.

Inicializar referências `specialties`, `uniqueKeys` e `doctors`. Usar `FieldValue.serverTimestamp()` e converter Timestamps para ISO na saída da API. Não capturar erros apenas para relançar `new Error(error.message)`, pois isso destruiria `statusCode`, `code` e stack de `AppError`.

```js
const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const { AppError } = require('../errors/AppError');

function toUniqueKey(normalizedName) {
  return `specialty_name_${Buffer.from(normalizedName).toString('base64url')}`;
}

function toSpecialty(doc) {
  if (!doc.exists) return null;
  const data = doc.data();
  return {
    id: doc.id,
    name: data.name,
    normalizedName: data.normalizedName,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
  };
}

class SpecialtyRepository {
  constructor() {
    this.collection = db.collection('specialties');
    this.uniqueKeys = db.collection('uniqueKeys');
    this.doctors = db.collection('doctors');
  }

  async findById(id) {
    return toSpecialty(await this.collection.doc(id).get());
  }
}

module.exports = { SpecialtyRepository };
```

Como `serverTimestamp` pode ainda não estar materializado no snapshot retornado dentro de uma transação, a estratégia mais simples é concluir a transação e executar `findById(id)` para montar a resposta.

#### Passo 3 — Implementar as regras no service

**Arquivo:** novo `backend/functions/src/services/SpecialtyService.js`.

O service deve aceitar dependência por construtor para facilitar teste, com valor padrão em produção. Aplicar whitelist e validar query antes de chamar repository.

```js
const { SpecialtyRepository } = require('../repositories/SpecialtyRepository');
const { AppError } = require('../errors/AppError');
const { normalizeSpecialtyName } = require('../utils/specialtyName');

class SpecialtyService {
  constructor(repository = new SpecialtyRepository()) {
    this.repository = repository;
  }

  async create(data = {}) {
    const unknownFields = Object.keys(data).filter((field) => field !== 'name');
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    return this.repository.create(normalizeSpecialtyName(data.name));
  }

  async findById(id) {
    if (!id) throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    const specialty = await this.repository.findById(id);
    if (!specialty) {
      throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
    }
    return specialty;
  }
}

module.exports = { SpecialtyService };
```

Adicionar `findAll`, `update` e `delete` seguindo as responsabilidades descritas na seção 4. O service não deve conhecer `req`/`res`.

#### Passo 4 — Implementar controller, rotas e montagem autenticada

**Arquivos:** novos `SpecialtyController.js`, `routes/specialties.js`; modificar `routes/index.js`.

O controller pode receber service pelo construtor. Todos os métodos async devem passar por `asyncHandler` para alcançar o error middleware.

```js
// controllers/SpecialtyController.js — exemplo proposto
const { SpecialtyService } = require('../services/SpecialtyService');

class SpecialtyController {
  constructor(service = new SpecialtyService()) {
    this.service = service;
  }

  async create(req, res) {
    const specialty = await this.service.create(req.body);
    return res.status(201).json({ data: specialty });
  }

  async findAll(req, res) {
    const specialties = await this.service.findAll(req.query);
    return res.status(200).json({ data: specialties, count: specialties.length });
  }

  async findById(req, res) {
    const specialty = await this.service.findById(req.params.id);
    return res.status(200).json({ data: specialty });
  }

  async update(req, res) {
    const specialty = await this.service.update(req.params.id, req.body);
    return res.status(200).json({ data: specialty });
  }

  async delete(req, res) {
    await this.service.delete(req.params.id);
    return res.status(204).send();
  }
}

module.exports = { SpecialtyController };
```

```js
// routes/specialties.js — exemplo proposto
const { Router } = require('express');
const { SpecialtyController } = require('../controllers/SpecialtyController');
const { asyncHandler } = require('../utils/asyncHandler');

const specialtiesRouter = Router();
const controller = new SpecialtyController();

specialtiesRouter.post('/', asyncHandler(controller.create.bind(controller)));
specialtiesRouter.get('/', asyncHandler(controller.findAll.bind(controller)));
specialtiesRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));
specialtiesRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
specialtiesRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

module.exports = { specialtiesRouter };
```

Se o Passo 3 aplicar autenticação global no router principal:

```js
router.use(authMiddleware);
router.use('/specialties', specialtiesRouter);
```

Se houver rotas públicas sob `/api`, aplicar `authMiddleware` especificamente antes de `specialtiesRouter`. Não aplicar duas vezes.

#### Passo 5 — Implementar criação e renomeação transacionais

**Arquivo:** `SpecialtyRepository.js`.

A criação reserva a chave única junto com o recurso. A atualização deve ler tudo antes de escrever, como exige a transação Firestore.

```js
async create(data) {
  const specialtyRef = this.collection.doc();
  const uniqueRef = this.uniqueKeys.doc(toUniqueKey(data.normalizedName));

  await db.runTransaction(async (transaction) => {
    const uniqueSnapshot = await transaction.get(uniqueRef);
    if (uniqueSnapshot.exists) {
      throw new AppError(
        409,
        'SPECIALTY_NAME_ALREADY_EXISTS',
        'Já existe uma especialidade com esse nome.',
      );
    }

    const timestamps = {
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    transaction.create(specialtyRef, { ...data, ...timestamps });
    transaction.create(uniqueRef, {
      type: 'specialtyName',
      value: data.normalizedName,
      resourceId: specialtyRef.id,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return this.findById(specialtyRef.id);
}
```

Pseudocódigo obrigatório para renomeação:

```js
// 1. Ler specialtyRef.
// 2. Se não existir: AppError 404.
// 3. Calcular oldUniqueRef e newUniqueRef.
// 4. Se a chave mudou, ler newUniqueRef antes de qualquer escrita.
// 5. Se newUniqueRef existe e resourceId !== id: AppError 409.
// 6. Atualizar name, normalizedName e updatedAt.
// 7. Se a chave mudou: criar newUniqueRef e apagar oldUniqueRef.
// 8. Após commit, reler specialtyRef para responder.
```

Não fazer `findById` fora da transação para decidir existência/renomeação, pois isso reabre janela de corrida.

#### Passo 6 — Implementar listagem e exclusão protegida

**Arquivo:** `SpecialtyRepository.js` e métodos correspondentes no service.

Listagem por prefixo:

```js
async findAll({ namePrefix, limit }) {
  let query = this.collection.orderBy('normalizedName', 'asc');

  if (namePrefix) {
    query = query.startAt(namePrefix).endAt(`${namePrefix}\uf8ff`);
  }

  const snapshot = await query.limit(limit).get();
  return snapshot.docs.map(toSpecialty);
}
```

Validação sugerida do limite no service:

```js
function parseLimit(value) {
  if (value === undefined || value === '') return 20;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError(400, 'INVALID_LIMIT', 'limit deve ser um inteiro entre 1 e 100.');
  }
  return limit;
}
```

Estrutura da exclusão transacional:

```js
async deleteIfUnused(id) {
  const specialtyRef = this.collection.doc(id);

  await db.runTransaction(async (transaction) => {
    const specialtySnapshot = await transaction.get(specialtyRef);
    if (!specialtySnapshot.exists) {
      throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
    }

    const doctorQuery = this.doctors.where('specialtyId', '==', id).limit(1);
    const doctorsSnapshot = await transaction.get(doctorQuery);
    if (!doctorsSnapshot.empty) {
      throw new AppError(
        409,
        'SPECIALTY_IN_USE',
        'A especialidade possui médicos vinculados.',
      );
    }

    const data = specialtySnapshot.data();
    const uniqueRef = this.uniqueKeys.doc(toUniqueKey(data.normalizedName));
    transaction.delete(uniqueRef);
    transaction.delete(specialtyRef);
  });
}
```

Observação: confirmar no Emulator a compatibilidade da versão instalada do Admin SDK com `transaction.get(query)`. Se necessário, a alternativa robusta é manter contador/vínculo técnico no documento da especialidade atualizado pelas transações de médico; não substituir por query fora da transação sem registrar a perda de garantia concorrente.

#### Passo 7 — Criar testes unitários e de integração

**Arquivos:** novos testes de service e API. Usar Firestore/Auth Emulator ou projeto isolado; nunca banco real de produção.

Teste unitário de exemplo com repository falso:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { SpecialtyService } = require('../../../src/services/SpecialtyService');

test('create normaliza nome antes de persistir', async () => {
  const repository = {
    create: async (data) => ({ id: 'sp-1', ...data }),
  };
  const service = new SpecialtyService(repository);

  const result = await service.create({ name: '  Cárdio   Pediátrica ' });

  assert.equal(result.name, 'Cárdio Pediátrica');
  assert.equal(result.normalizedName, 'cardio pediatrica');
});
```

Teste HTTP de exemplo:

```js
test('POST /api/specialties rejeita nome duplicado', async () => {
  await authenticatedRequest.post('/api/specialties').send({ name: 'Cardiologia' }).expect(201);

  const response = await authenticatedRequest
    .post('/api/specialties')
    .send({ name: '  CARDIOLOGIA ' })
    .expect(409);

  assert.equal(response.body.error.code, 'SPECIALTY_NAME_ALREADY_EXISTS');
});
```

Executar também teste concorrente com duas criações simultâneas e afirmar que apenas uma retorna 201 e apenas um documento principal é criado.

#### Passo 8 — Documentar o contrato para o Passo 6 (Médicos)

**Arquivo:** documentação técnica/README do backend ou comentário de contrato no teste de integração; não criar abstração sem uso.

O cadastro/alteração de médico deverá ler a especialidade dentro da própria transação de escrita. Esse comportamento é parte da garantia de exclusão segura.

```js
// Exemplo futuro do DoctorRepository; não implementar no Passo 4.
await db.runTransaction(async (transaction) => {
  const specialtySnapshot = await transaction.get(specialtyRef);
  if (!specialtySnapshot.exists) {
    throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
  }

  transaction.create(doctorRef, doctorData);
});
```

Sem esse contrato, uma criação de médico concorrente pode produzir referência órfã após a exclusão da especialidade.

### 8. Regras e cuidados

- **Autenticação:** todas as cinco rotas exigem perfil interno válido; não duplicar middleware se o router principal já protege o grupo.
- **Whitelist:** aceitar somente `name` em create/update. Nunca aceitar `id`, `normalizedName`, timestamps ou metadados técnicos do cliente.
- **Nome exibido x normalizado:** preservar acentos na exibição e usar a versão normalizada somente para igualdade/ordenação/busca.
- **Unicidade:** somente a reserva transacional em `uniqueKeys` é a fonte de garantia. Uma query pode ser usada para diagnóstico, não para constraint.
- **ID técnico:** codificar o nome; não usar texto bruto como ID por causa de `/` e caracteres/limites de caminho.
- **Transações:** realizar todas as leituras antes das escritas; não executar chamadas HTTP dentro de transação; callbacks podem repetir, então não produzir efeitos externos/logs de auditoria não idempotentes dentro deles.
- **Erros:** preservar `AppError`; não envolver tudo em `new Error(error.message)`.
- **Exclusão:** não aplicar cascade e não liberar chave única se a exclusão for bloqueada.
- **Renomeação:** chave nova, documento e remoção da chave antiga formam uma única unidade atômica.
- **Filtro:** `name` significa prefixo normalizado, não substring. Documentar isso para o frontend.
- **Limite:** nunca listar a coleção inteira sem limite.
- **Timestamps:** usar relógio do servidor. Não confiar em datas enviadas pelo cliente.
- **Índice:** `orderBy('normalizedName')` usa índice simples automático. A query de médicos por `specialtyId` também tende a usar índice simples; registrar qualquer índice solicitado pelo Emulator no Passo 8 do plano.
- **Privacidade:** especialidade não contém dado sensível, mas logs ainda não devem incluir token/header.
- **Passo futuro de médicos:** sua transação deve validar a especialidade para sustentar a integridade concorrente.

### 9. Validação da solução

#### Cenários unitários do service

1. Nome válido é limpo e normalizado.
2. Nome ausente, não string, vazio, curto ou longo retorna `400 VALIDATION_ERROR`.
3. Campos desconhecidos são rejeitados.
4. Update vazio é rejeitado.
5. `limit` ausente usa 20; valores 1 e 100 são aceitos; zero, decimal, texto e acima de 100 são rejeitados.
6. `findById` converte `null` em `404 SPECIALTY_NOT_FOUND`.
7. Filtro com acento/caixa é normalizado antes do repository.

#### Cenários de integração repository/Firestore

1. Create grava `specialties` e `uniqueKeys` atomicamente.
2. Duas criações concorrentes equivalentes resultam em um sucesso e um 409.
3. Nomes equivalentes por espaços, caixa e acentos não duplicam.
4. Renomear para nome livre troca as chaves corretamente.
5. Renomear para nome ocupado retorna 409 e preserva documento/chaves anteriores.
6. Falha transacional não deixa chave órfã.
7. Listagem ordena e filtra por prefixo.
8. Exclusão livre remove especialidade e chave.
9. Exclusão com médico vinculado retorna 409 e não remove nada.
10. Corrida entre exclusão e criação futura de médico não produz referência órfã, após o Passo 6 implementar o contrato.

#### Cenários HTTP

1. Sem token retorna 401; token sem perfil/permissão retorna 403 conforme Passo 3.
2. Create retorna 201 e envelope `{ data }`.
3. List retorna 200 com `{ data, count }`.
4. Detail/update retornam 200; ID inexistente retorna 404.
5. Delete retorna 204 sem corpo.
6. Duplicidade e uso por médico retornam 409 com códigos estáveis.
7. Erros seguem `{ error: { code, message, details? } }` sem stack.

#### Critérios de conclusão

- As cinco rotas estão montadas sob `/api/specialties` e protegidas.
- Camadas não misturam HTTP, regra de negócio e Firestore.
- Nome é obrigatório, normalizado e único sob concorrência.
- Listagem é ordenada, filtrável por prefixo e limitada.
- Renomeação preserva consistência das chaves.
- Exclusão é bloqueada quando houver médico e não realiza cascade.
- Todos os status e envelopes seguem os Passos 2 e 4 do plano.
- Testes unitários e integração cobrem sucesso, validação, concorrência e integridade.

### 10. Referências e pendências

#### Referências

- Plano principal: `.plans/2026-11-24-mvp-clinica-medica.md`, especialmente Passo 4, contratos de API, validações e decisões Firestore.
- Análise anterior: `.plans/analises/backend-http/2026-11-24-infraestrutura-http-padrao-erros.md`, especialmente `AppError`, `asyncHandler`, envelopes e testabilidade de `app.js`.
- READMEs do backend: convenção route/controller/service/repository.

#### Pendências não bloqueantes

1. **Permissões por cargo:** o plano assume temporariamente recepcionista e médico com o mesmo acesso. Caso a matriz mude, aplicar `authorize(...)` nas rotas sem alterar as camadas internas.
2. **Tamanho mínimo/máximo do nome:** a proposta usa 2–100 caracteres; o plano exige apenas nome obrigatório. Confirmar esses limites antes de implementar ou tratá-los como decisão técnica do MVP.
3. **Campos desconhecidos:** recomendação é rejeitar com 400. O projeto ainda não definiu política global entre rejeitar e ignorar.
4. **Busca:** a proposta é prefixo. Substring/fuzzy search exigiria outra estratégia e não deve ser inferida do requisito “filtro por nome”.
5. **Transação com query:** validar `transaction.get(query)` no Firebase Emulator e na versão `firebase-admin ^12.0.0`. Se houver limitação prática, adotar contador/vínculo técnico atualizado pelas transações de médicos; não degradar silenciosamente para check fora da transação.
6. **Exposição de `normalizedName`:** pode ser útil ao frontend, mas é metadado interno. Recomendação: omitir da resposta pública e mantê-lo apenas no repository; os exemplos o mostram para clareza de implementação.

#### Divergência entre plano e estado atual

O plano trata os Passos 1–3 como antecessores concluídos, mas o código atual ainda contém TODOs nessas áreas. O CRUD de Especialidades não deve ser implementado sobre `db = null`, autenticação incompleta ou error handler vazio. Executar e validar os Passos 1–3 antes do Passo 4 evita criar tratamento de erro provisório e rotas desprotegidas.
