# Análise de Implementação: Autenticação, autorização básica e perfil do usuário

### 1. Objetivo

Detalhar a execução do **Passo 3 — Implementar autenticação, autorização básica e perfil do usuário** do plano `.plans/2026-11-24-mvp-clinica-medica.md`.

O resultado esperado é que a API:

- aceite somente `Authorization: Bearer <Firebase ID token>` nas rotas protegidas;
- valide o token e o estado da conta no Firebase Authentication;
- exija um perfil correspondente em `users/{uid}` no Firestore;
- disponibilize em `req.user` apenas a identidade e o perfil interno validados;
- exponha `GET /api/me` sem senha nem claims desnecessários;
- permita declarar papéis aceitos por rota;
- mantenha criação de contas e perfis em um fluxo administrativo, sem autocadastro público;
- tenha as operações de perfil organizadas nas camadas route/controller/service/repository.

Esta análise não implementa os arquivos funcionais. O frontend de login, restauração de sessão e rotas protegidas pertence ao Passo 9 do plano; neste passo o frontend é apenas consumidor futuro do contrato `/api/me`.

### 2. Contexto atual

O backend é CommonJS e segue `route -> controller -> service -> repository -> Firestore`, mas o fluxo do Passo 3 ainda não existe de fato:

1. `src/config/firebase.js` exporta `db` e `auth` como `null`; sua conclusão no Passo 1 é pré-requisito.
2. `src/middlewares/auth.js` contém somente TODOs. Ele ainda não importa o Admin Auth, não valida o header e não consulta o perfil.
3. `src/routes/index.js` não monta `usersRouter` nem declara `/me`.
4. `src/routes/users.js` sugere `POST /users` público, herança do template que contradiz a decisão do plano de não haver autocadastro.
5. `UserController`, `UserService` e `UserRepository` retornam valores provisórios. O repository mistura a exclusão do Auth com Firestore e recomenda `Promise.all`, operação que pode deixar estado parcial.
6. Não existe `src/middlewares/authorize.js`, `scripts/createUser.js` ou suíte de testes.
7. A documentação do template afirma que autenticação e CRUD já estão implementados, mas o código confirma o contrário; o código real prevalece.
8. O Passo 2 propõe `AppError`, `asyncHandler`, `app.js` e o contrato `{ error: { code, message, details? } }`. Esta análise os trata como dependências já concluídas, sem redefini-los.

O modelo definido pelo plano para `users/{uid}` é:

```json
{
  "name": "Nome interno",
  "email": "usuario@clinica.example",
  "role": "receptionist",
  "doctorId": null,
  "createdAt": "Firestore Timestamp",
  "updatedAt": "Firestore Timestamp"
}
```

O ID do documento é o UID do Firebase Auth e também deve ser devolvido como `id`. Os únicos papéis previstos hoje são `receptionist` e `doctor`.

### 3. Solução proposta

#### 3.1 Separar autenticação, autorização e administração

- `authMiddleware` autentica a identidade, verifica conta revogada/desabilitada, carrega o perfil e forma `req.user`.
- `authorize(...roles)` decide se o papel já autenticado pode entrar em uma rota.
- `UserService` valida e gerencia perfis; não interpreta headers nem responde HTTP.
- `UserRepository` acessa somente a coleção `users`. Operações no Firebase Auth devem ser explícitas no serviço administrativo/script, e não escondidas em métodos Firestore genéricos.

Essa separação evita que um token válido sem vínculo interno seja suficiente para acessar dados clínicos.

#### 3.2 Contrato de `req.user`

Após autenticação, padronizar:

```js
req.user = {
  id: decodedToken.uid,
  email: decodedToken.email,
  name: profile.name,
  role: profile.role,
  doctorId: profile.doctorId ?? null,
};
```

O middleware deve comparar o email do perfil com o email do Auth, normalizados em minúsculas. Divergência indica provisionamento inconsistente e deve resultar em `403 USER_PROFILE_MISMATCH`, sem tentar corrigir dados durante uma requisição clínica.

#### 3.3 Validação do token e da conta

Usar `auth.verifyIdToken(token, true)`. O segundo argumento habilita a verificação de revogação; a consulta adicional ao Auth também permite rejeitar conta desabilitada. Mapear token ausente/malformado e falhas de credencial para `401`, enquanto perfil inexistente/inválido é `403`: o primeiro significa que a identidade não foi comprovada; o segundo, que ela não está habilitada como usuário interno.

Nunca registrar o header, token, senha ou o objeto completo retornado pelo Firebase.

#### 3.4 Perfil e `/api/me`

`GET /api/me` deve passar por `authMiddleware` e devolver `{ data: req.user }`. Não é necessário consultar o Firestore outra vez, pois o middleware já produziu o perfil validado.

O middleware deve validar defensivamente `name`, `email` e `role` em cada requisição. `doctorId` é opcional; quando presente, deve ser string não vazia. A existência e reciprocidade do vínculo com `doctors/{doctorId}` serão consolidadas no Passo 6, mas o perfil já deve transportar esse campo.

#### 3.5 Autorização básica

Criar uma factory `authorize(...allowedRoles)`. Ela deve ser aplicada depois de `authMiddleware`, rejeitar ausência de usuário autenticado como erro de configuração/401 e papel fora da lista como `403 FORBIDDEN`.

Para os CRUDs clínicos do MVP, o plano assume acesso equivalente para `receptionist` e `doctor`; declarar ambos explicitamente torna a política visível e permite restringi-la depois sem alterar controllers.

#### 3.6 Provisionamento e CRUD administrativo

Não montar `POST /api/users` como rota pública. A recomendação para o MVP é criar `scripts/createUser.js`, executado por operador com service account, que:

1. recebe `name`, `email`, `role`, senha inicial e `doctorId?` por argumentos/entrada segura;
2. valida todos os dados antes de escrever;
3. cria a conta via `auth.createUser`;
4. cria `users/{uid}` via `UserService`/repository;
5. se a gravação do perfil falhar, tenta compensar removendo a conta recém-criada;
6. não imprime nem persiste a senha.

O CRUD de perfil deve ser concluído nas quatro camadas para reaproveitamento administrativo, porém **não há papel `admin` definido para autorizar `GET/POST/PATCH/DELETE /api/users`**. Portanto, a recomendação segura é montar somente `/api/me` e manter o CRUD administrativo fora da superfície HTTP até a clínica decidir quem administra usuários. Se a equipe optar conscientemente por expor essas rotas no MVP, deve registrar que ambos os papéis têm acesso e aplicar `authorize('receptionist', 'doctor')`; isso é mais permissivo e não é a recomendação desta análise.

Atualizações devem aceitar somente `name` e, no fluxo administrativo, `role`/`doctorId`. `id`, `email`, `createdAt` e `updatedAt` não podem vir livremente do cliente. Alteração de email exige operação coordenada no Firebase Auth e Firestore e fica fora do PATCH simples.

Exclusão de conta não é atômica entre Auth e Firestore. Evitar `Promise.all`: primeiro desabilitar a conta no Auth, depois remover/arquivar o perfil e por fim excluir a conta conforme política aprovada. Como auditoria/retenção e vínculos históricos ainda não foram definidos, `DELETE /api/users/:id` não deve ser publicado nesta etapa; o método pode existir para o script administrativo, com falhas parciais registradas e recuperáveis.

### 4. Funções e componentes envolvidos

#### `authMiddleware` — existente, a modificar em `src/middlewares/auth.js`

- **Entrada:** `req.headers.authorization`.
- **Processamento:** valida exatamente o esquema Bearer e token não vazio; chama `verifyIdToken(token, true)`; consulta `UserRepository.findById(uid)`; valida campos, papel e consistência de UID/email; monta `req.user`.
- **Saída:** chama `next()` ou encaminha `AppError` 401/403 ao error handler.
- **Integrações:** Firebase Admin Auth, `UserRepository`, `AppError`.
- **Regras:** não responder diretamente nem expor erro do SDK; `401 AUTH_TOKEN_REQUIRED/AUTH_TOKEN_INVALID`, `403 USER_PROFILE_NOT_FOUND/USER_PROFILE_INVALID/USER_PROFILE_MISMATCH`.

#### `authorize(...allowedRoles)` — proposto em `src/middlewares/authorize.js`

- **Entrada:** lista de papéis na configuração e `req.user.role` na requisição.
- **Processamento:** valida configuração não vazia e compara o papel autenticado.
- **Saída:** `next()` ou `AppError(403, 'FORBIDDEN', ...)`.
- **Integrações:** `authMiddleware` deve executá-lo antes.
- **Regra:** não consultar banco e não confiar em role enviado no body/token custom claim; a fonte é o perfil Firestore já validado.

#### `getMe` — método proposto em `UserController.js`

- **Entrada:** `req.user`.
- **Processamento:** nenhum acesso adicional ao banco.
- **Saída:** `200 { data: req.user }`.
- **Integrações:** rota `GET /me` e `authMiddleware`.

#### `UserRepository.create(data)` — existente, a implementar

- **Entrada:** `id`, `name`, `email`, `role`, `doctorId?` já validados.
- **Processamento:** cria `users/{id}` com `Timestamp` de servidor para `createdAt`/`updatedAt`; usar `create` ou transação para não sobrescrever perfil existente.
- **Saída:** perfil serializável com `id`.
- **Regra:** não definir role padrão genérico `user`; somente `receptionist` ou `doctor`.

#### `UserRepository.findById(id)` — existente, a implementar

- **Entrada:** UID.
- **Processamento:** lê `users/{uid}`.
- **Saída:** `{ id, ...data }` ou `null`.
- **Integrações:** middleware e service.

#### `UserRepository.findAll(options)` — existente, a implementar

- **Entrada:** limite conservador e cursor opcional quando o endpoint administrativo for publicado.
- **Processamento:** consulta Firestore ordenada de modo estável.
- **Saída:** perfis sem credenciais.
- **Regra:** não fazer listagem irrestrita por padrão.

#### `UserRepository.update(id, changes)` — existente, a implementar

- **Entrada:** whitelist produzida pelo service.
- **Processamento:** update parcial e `updatedAt` do servidor.
- **Saída:** perfil relido após atualização.
- **Regra:** repository não deve espalhar `...req.body` no documento.

#### `UserRepository.delete(id)` — existente, a corrigir

- **Entrada:** UID.
- **Processamento:** remove somente o perfil Firestore, quando orquestrado por fluxo administrativo.
- **Saída:** `void`.
- **Regra:** remover `auth.deleteUser` e `Promise.all` deste método; Auth e Firestore são recursos distintos e a compensação pertence ao service/script.

#### `UserService.createProfile(data)` — evolução proposta de `create`

- **Entrada:** identidade criada no Auth e campos de perfil.
- **Processamento:** normaliza email/nome, valida role e doctorId, rejeita duplicidade e chama repository.
- **Saída:** perfil criado.
- **Erros:** `400 VALIDATION_ERROR`, `409 USER_PROFILE_ALREADY_EXISTS`.

#### `UserService.findById`, `findAll`, `updateProfile`, `deleteUser` — existentes/propostos

- **Responsabilidade:** existência, whitelist, papéis permitidos e coordenação de efeitos externos.
- **Entradas:** UID e DTOs explícitos.
- **Saídas:** perfil/lista ou vazio na exclusão.
- **Regras:** `updateProfile` rejeita body vazio/campos desconhecidos; `deleteUser` precisa prevenir autoexclusão e considerar `doctorId`/histórico antes de publicação HTTP.

#### `createUser` — proposto em `scripts/createUser.js`

- **Entrada:** argumentos administrativos; senha deve ser obtida sem aparecer no histórico quando possível.
- **Processamento:** valida, cria Auth, cria perfil e compensa falha do segundo passo.
- **Saída:** UID/email/role, nunca senha/token.
- **Integrações:** `auth`, `UserService`.

### 5. Arquivos envolvidos

| Classificação | Caminho | Situação atual | Alteração/responsabilidade | Etapa |
|---|---|---|---|---|
| MODIFICAR | `backend/functions/src/middlewares/auth.js` | TODO; valida somente token em comentários | Verificar token/conta, carregar e validar perfil, montar `req.user` | 2 |
| CRIAR | `backend/functions/src/middlewares/authorize.js` | Não existe | Factory de autorização por role | 3 |
| MODIFICAR | `backend/functions/src/routes/index.js` | Router vazio | Montar `/me`, autenticação e routers protegidos | 4 |
| MODIFICAR | `backend/functions/src/routes/users.js` | Sugere POST público e PUT | Remover rota pública, adotar PATCH e condicionar endpoints administrativos | 6 |
| MODIFICAR | `backend/functions/src/controllers/UserController.js` | Respostas 501 provisórias | Implementar `getMe` e tradução HTTP enxuta do CRUD | 4 e 6 |
| MODIFICAR | `backend/functions/src/services/UserService.js` | Métodos provisórios | Validações, whitelist, papéis e coordenação administrativa | 1, 5 e 6 |
| MODIFICAR | `backend/functions/src/repositories/UserRepository.js` | Firestore/Auth nulos e `Promise.all` sugerido | CRUD exclusivo de perfis Firestore e timestamps | 1 e 5 |
| CRIAR | `backend/functions/scripts/createUser.js` | Não existe | Provisionamento interno controlado e compensação | 7 |
| CRIAR | `backend/functions/tests/unit/authorize.test.js` | Não existe | Testar matriz e negações | 8 |
| CRIAR | `backend/functions/tests/unit/UserService.test.js` | Não existe | Testar regras de perfil com repository mockado | 8 |
| CRIAR | `backend/functions/tests/http/auth.test.js` | Não existe | Testar middleware, `/me` e contratos HTTP | 8 |
| REUTILIZAR | `backend/functions/src/config/firebase.js` | Incompleto; deve ser concluído no Passo 1 | Fornecer `auth` e `db` reais | 1–8 |
| REUTILIZAR | `backend/functions/src/errors/AppError.js` | Proposto pelo Passo 2 | Erros operacionais estáveis | 1–8 |
| REUTILIZAR | `backend/functions/src/utils/asyncHandler.js` | Proposto pelo Passo 2 | Encaminhar rejeições ao error handler | 2–6 |
| REUTILIZAR | `backend/functions/src/app.js` | Proposto pelo Passo 2 | Hospedar router em `/api` e error handler | 4 e 8 |
| MODIFICAR | `backend/functions/README.md` | Declara funcionalidades ainda inexistentes | Documentar provisionamento, papéis, `/me` e ausência de cadastro público | 7 |

Não modificar `frontend/src/**` neste passo; esses arquivos pertencem ao Passo 9.

### 6. Diagrama de implementação

```mermaid
flowchart LR
    FE[Cliente] -->|Bearer ID token| ROUTE[Express route]
    ROUTE --> AUTHMW[authMiddleware]
    AUTHMW -->|verifyIdToken token,true| FBA[Firebase Auth]
    AUTHMW -->|findById uid| UR[UserRepository]
    UR --> USERS[(Firestore users/uid)]
    FBA --> ID[Identidade válida/ativa]
    USERS --> PROFILE[Perfil interno]
    ID --> MERGE[Validar UID e email]
    PROFILE --> MERGE
    MERGE --> REQ[req.user]
    REQ --> AZ[authorize roles]
    AZ -->|papel aceito| CT[Controller]
    AZ -->|papel negado| E403[AppError 403]
    CT -->|GET /api/me| OUT[200 data perfil]
    AUTHMW -->|token ausente/inválido| E401[AppError 401]
    AUTHMW -->|perfil ausente/inválido| E403

    SCRIPT[scripts/createUser.js] -->|createUser| FBA
    SCRIPT --> US[UserService]
    US --> UR
```

### 7. Passo a passo de implementação

Os blocos são exemplos propostos para a implementação futura; não foram aplicados.

#### Passo 1 — Definir DTO, papéis e persistência do perfil

**Arquivos:** `UserService.js`, `UserRepository.js`.

Centralizar os papéis permitidos, criar whitelist de perfil e fazer o repository tratar somente Firestore. Usar timestamps do servidor e uma criação que falhe se o documento existir.

```js
const ALLOWED_ROLES = new Set(['receptionist', 'doctor']);

async createProfile({ id, name, email, role, doctorId }) {
  const profile = {
    id: id?.trim(),
    name: name?.trim(),
    email: email?.trim().toLowerCase(),
    role,
    ...(doctorId ? { doctorId: doctorId.trim() } : {}),
  };

  if (!profile.id || !profile.name || !profile.email || !ALLOWED_ROLES.has(role)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Perfil de usuário inválido.');
  }

  if (await this.userRepository.findById(profile.id)) {
    throw new AppError(409, 'USER_PROFILE_ALREADY_EXISTS', 'Perfil já cadastrado.');
  }

  return this.userRepository.create(profile);
}
```

#### Passo 2 — Implementar autenticação e carregamento do perfil

**Arquivo:** `src/middlewares/auth.js`.

Extrair o token sem aceitar esquemas alternativos, validar revogação/conta e carregar o documento pelo UID. Encaminhar erros conhecidos ao middleware global.

```js
const { auth } = require('../config/firebase');
const { UserRepository } = require('../repositories/UserRepository');
const { AppError } = require('../errors/AppError');

const users = new UserRepository();

async function authMiddleware(req, res, next) {
  try {
    const match = req.get('authorization')?.match(/^Bearer\s+(\S+)$/i);
    if (!match) {
      throw new AppError(401, 'AUTH_TOKEN_REQUIRED', 'Token de autenticação obrigatório.');
    }

    const decoded = await auth.verifyIdToken(match[1], true);
    const profile = await users.findById(decoded.uid);

    if (!profile) {
      throw new AppError(403, 'USER_PROFILE_NOT_FOUND', 'Usuário não habilitado no sistema.');
    }

    if (profile.email?.toLowerCase() !== decoded.email?.toLowerCase()) {
      throw new AppError(403, 'USER_PROFILE_MISMATCH', 'Perfil interno inconsistente.');
    }

    req.user = {
      id: decoded.uid,
      email: decoded.email,
      name: profile.name,
      role: profile.role,
      doctorId: profile.doctorId ?? null,
    };
    return next();
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError(401, 'AUTH_TOKEN_INVALID', 'Token inválido ou expirado.'));
  }
}
```

Antes de montar `req.user`, validar explicitamente `name`, `role` e `doctorId`; o exemplo foi abreviado para evidenciar o fluxo.

#### Passo 3 — Criar autorização declarativa por papel

**Arquivo:** novo `src/middlewares/authorize.js`.

```js
const { AppError } = require('../errors/AppError');

function authorize(...allowedRoles) {
  if (allowedRoles.length === 0) {
    throw new Error('authorize exige ao menos um papel.');
  }

  return function authorizationMiddleware(req, res, next) {
    if (!req.user) {
      return next(new AppError(401, 'AUTH_REQUIRED', 'Autenticação obrigatória.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Usuário sem permissão para esta operação.'));
    }
    return next();
  };
}

module.exports = { authorize };
```

#### Passo 4 — Expor o perfil autenticado em `/api/me`

**Arquivos:** `UserController.js`, `routes/index.js`.

Usar o perfil já carregado, sem segunda leitura:

```js
// UserController.js
getMe(req, res) {
  return res.status(200).json({ data: req.user });
}

// routes/index.js
const userController = new UserController();
router.get('/me', authMiddleware, userController.getMe.bind(userController));
```

O health check permanece público em `GET /`; as rotas clínicas futuras devem receber `authMiddleware` e `authorize('receptionist', 'doctor')` no router agregador ou em cada router.

#### Passo 5 — Implementar atualização seletiva do perfil

**Arquivos:** `UserService.js`, `UserRepository.js`.

Não repassar o body inteiro ao Firestore. O fluxo de autoatendimento, se criado no futuro, deve aceitar somente `name`; `role` e `doctorId` são administrativos.

```js
async updateProfile(id, input, { allowAdministrativeFields = false } = {}) {
  const allowed = allowAdministrativeFields
    ? ['name', 'role', 'doctorId']
    : ['name'];
  const changes = Object.fromEntries(
    Object.entries(input).filter(([key]) => allowed.includes(key)),
  );

  if (Object.keys(changes).length === 0) {
    throw new AppError(400, 'EMPTY_UPDATE', 'Nenhum campo válido para atualização.');
  }
  await this.findById(id);
  return this.userRepository.update(id, changes);
}
```

Também rejeitar campos desconhecidos em vez de ignorá-los silenciosamente, para revelar erros do cliente.

#### Passo 6 — Concluir o CRUD sem abrir autocadastro

**Arquivos:** `routes/users.js`, `UserController.js`, `UserService.js`, `UserRepository.js`.

Controllers devem somente extrair entrada, chamar o service e devolver envelopes/status. Enquanto não houver política administrativa, não montar o router em produção. Caso a decisão seja expor temporariamente para os dois papéis, a proteção mínima é:

```js
usersRouter.use(authMiddleware, authorize('receptionist', 'doctor'));
usersRouter.get('/', asyncHandler(userController.findAll.bind(userController)));
usersRouter.get('/:id', asyncHandler(userController.findById.bind(userController)));
usersRouter.patch('/:id', asyncHandler(userController.update.bind(userController)));
// POST e DELETE permanecem no script até a política administrativa ser definida.
```

Não manter o `POST /users` público existente nos comentários do template.

#### Passo 7 — Criar provisionamento administrativo compensável

**Arquivos:** novo `scripts/createUser.js`, `backend/functions/README.md`.

O script cria Auth antes do perfil e desfaz a conta recém-criada se o perfil falhar:

```js
let createdAuthUser;
try {
  createdAuthUser = await auth.createUser({ email, password, displayName: name });
  const profile = await userService.createProfile({
    id: createdAuthUser.uid, name, email, role, doctorId,
  });
  console.log(JSON.stringify({ id: profile.id, email: profile.email, role: profile.role }));
} catch (error) {
  if (createdAuthUser) {
    await auth.deleteUser(createdAuthUser.uid).catch(() => undefined);
  }
  throw error;
}
```

Preferir senha via prompt sem eco ou arquivo temporário seguro; não aceitar senha como argumento documentado em exemplos que ficariam no histórico do shell.

#### Passo 8 — Testar autenticação, autorização e perfis

**Arquivos:** novos testes unitários/HTTP e scripts de teste em `package.json` conforme a infraestrutura escolhida no Passo 2.

Injetar/mocar Auth e repository nos testes unitários. Nos testes HTTP, usar Firebase Emulator Suite ou projeto isolado; nunca credenciais/dados de produção.

```js
test('GET /api/me rejeita usuário autenticado sem perfil', async () => {
  auth.verifyIdToken.mockResolvedValue({ uid: 'uid-sem-perfil', email: 'a@b.test' });
  userRepository.findById.mockResolvedValue(null);

  const response = await request(app)
    .get('/api/me')
    .set('Authorization', 'Bearer token-valido')
    .expect(403);

  assert.equal(response.body.error.code, 'USER_PROFILE_NOT_FOUND');
});
```

### 8. Regras e cuidados

- Token válido não basta: o documento `users/{uid}` válido é obrigatório.
- Usar `401` para falha de autenticação e `403` para identidade autenticada sem perfil/permissão.
- A fonte de UID/email é Firebase Auth; a fonte de name/role/doctorId é Firestore.
- Não aceitar `role`, `id`, `email` ou timestamps em atualização de autoatendimento.
- Não criar papel implícito `user`; valores aceitos são exatamente `receptionist` e `doctor`.
- Não manter cadastro público nem rota `/register` funcional; o frontend será ajustado no Passo 9.
- Não armazenar ou retornar senha. Não registrar token/header, payload completo, dados pessoais ou erro cru do Firebase.
- `verifyIdToken(token, true)` possui custo adicional por verificar revogação, aceitável para o MVP interno. Se desempenho exigir cache futuro, a invalidação de conta desabilitada deve continuar correta.
- A exclusão entre Firebase Auth e Firestore não é transacional. Não usar `Promise.all`; adotar sequência recuperável/compensação e documentar falhas parciais.
- Bloquear autoexclusão e definir tratamento de histórico/vínculo médico antes de publicar DELETE.
- Um usuário com role `doctor` sem `doctorId` pode autenticar no MVP porque o vínculo é opcional no plano, mas regras futuras de “minha agenda” devem exigir o vínculo.
- Aplicar autorização no backend mesmo que o frontend esconda controles.
- As regras do Firestore do Passo 8 devem negar acesso direto do frontend; Admin SDK ignora essas regras, portanto a API é a fronteira de autorização.

### 9. Validação da solução

#### Testes unitários

1. `authorize` aceita cada papel permitido e rejeita papel diferente.
2. `UserService` aceita somente `receptionist`/`doctor`, normaliza email e valida campos.
3. Criação duplicada retorna `409 USER_PROFILE_ALREADY_EXISTS`.
4. Atualização rejeita body vazio, campos desconhecidos e role inválida.
5. Repository cria/lê/atualiza sem senha e sem sobrescrever `createdAt`.
6. Provisionamento compensa a conta Auth quando a criação do perfil falha.

#### Testes de integração HTTP

1. Sem header, esquema diferente de Bearer, token vazio, inválido, expirado ou revogado: `401` no contrato padrão.
2. Conta desabilitada: `401` sem mensagem interna do Firebase.
3. Token válido sem perfil: `403 USER_PROFILE_NOT_FOUND`.
4. Perfil com role inválida/campos obrigatórios ausentes: `403 USER_PROFILE_INVALID`.
5. Email divergente entre Auth e perfil: `403 USER_PROFILE_MISMATCH`.
6. Token e perfil válidos: `GET /api/me` retorna `200 { data: { id, email, name, role, doctorId } }`.
7. Resposta nunca contém senha, token, claims administrativas ou stack.
8. Rota protegida com role aceita funciona; role não aceita retorna `403 FORBIDDEN`.
9. Rota clínica sem token é interrompida antes do controller/repository de domínio.

#### Verificação manual controlada

```bash
curl -i http://localhost:3001/api/me
curl -i -H 'Authorization: Bearer TOKEN_DE_TESTE' http://localhost:3001/api/me
```

Executar somente contra emuladores/projeto de desenvolvimento. Confirmar no Firestore que o ID do perfil é exatamente o UID e que não há campo de senha.

#### Critérios de conclusão

- `/api/me` só responde a conta ativa com perfil interno válido.
- `req.user` tem contrato estável e não expõe o token decodificado inteiro.
- Autorização por role é reutilizável e aplicada depois da autenticação.
- Nenhum endpoint de criação de usuário está público.
- Provisionamento controlado cria Auth e perfil correspondente ou compensa a falha.
- CRUD de perfil respeita arquitetura, whitelist e contrato de erros.
- Todos os cenários 401/403 e o caminho feliz possuem testes.
- Nenhuma senha, token ou credencial aparece em Firestore, resposta ou logs.

### 10. Referências e pendências

#### Referências

- Plano principal: `.plans/2026-11-24-mvp-clinica-medica.md`, especialmente Passo 3, contratos HTTP, decisões arquiteturais, riscos e questões em aberto.
- Análise dependente: `.plans/analises/backend-http/2026-11-24-infraestrutura-http-padrao-erros.md`.
- Implementação atual inspecionada: `auth.js`, `routes/index.js`, `routes/users.js`, `UserController.js`, `UserService.js`, `UserRepository.js`, `config/firebase.js` e READMEs do backend.

#### Pendências relevantes

1. **Administração de usuários:** não existe papel `admin` nem regra dizendo qual papel pode listar, alterar ou excluir terceiros. Até essa decisão, manter CRUD administrativo fora da API e usar script/console. Esta pendência não bloqueia autenticação, `/me` nem os CRUDs clínicos.
2. **Exclusão e retenção:** o plano não define auditoria/retenção de perfis nem o efeito sobre médico/consultas. Não publicar DELETE antes dessa definição.
3. **Vínculo médico:** reciprocidade entre `users.doctorId` e `doctors.userId` será implementada no Passo 6; o Passo 3 apenas valida o formato e transporta o valor.
4. **Infraestrutura prévia:** esta implementação depende da conclusão real dos Passos 1 e 2; hoje `firebase.js`, servidor e error handler continuam incompletos.
5. **Documentação divergente:** READMEs do template mencionam login/register próprios, criptografia de senha e funcionalidades já implementadas. Devem ser corrigidos porque Firebase Auth é a única fonte de credenciais e o sistema não terá registro público.
