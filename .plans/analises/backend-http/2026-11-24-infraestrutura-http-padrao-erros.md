# Análise de Implementação: Infraestrutura HTTP e padrão de erros

### 1. Objetivo

Detalhar como executar o **Passo 2 — Completar a infraestrutura HTTP e o padrão de erros** do plano do MVP, considerando o **Passo 1 — Configurar o projeto Firebase e os ambientes** como dependência.

O resultado esperado é um backend Express que:

- possa ser carregado sem abrir uma porta, permitindo testes de integração;
- inicie o processo HTTP em um ponto de entrada pequeno;
- carregue configuração de ambiente antes dos módulos dependentes;
- aplique CORS e parsing JSON de forma controlada;
- exponha um health check;
- monte a API sob `/api`;
- transforme rota inexistente, JSON inválido, erro operacional e erro inesperado em um único contrato JSON;
- não exponha stack trace ou detalhes internos ao cliente.

Esta análise não implementa os arquivos funcionais.

### 2. Contexto atual

O backend está localizado em `backend/functions` e usa CommonJS, Express 4.18, `cors` e `dotenv`.

O fluxo HTTP ainda não funciona:

1. `src/server.js` contém apenas TODOs e chama `app.get(...)` sem que `app` tenha sido declarado. Executar `npm start` atualmente causa `ReferenceError`.
2. Não existe `src/app.js`; criação da aplicação e abertura da porta estão previstas no mesmo arquivo. Isso dificultaria testes com Supertest e poderia abrir uma porta ao importar o módulo.
3. `src/routes/index.js` cria e exporta um `Router`, mas ainda não monta routers de domínio. Ele pode ser reutilizado no Passo 2 e expandido nos passos seguintes.
4. `src/middlewares/error.js` está vazio e sua assinatura possui três argumentos. No Express, um error handler precisa obrigatoriamente da assinatura com quatro parâmetros: `(error, req, res, next)`.
5. Não existe middleware de 404 nem classe de erro operacional.
6. O Passo 1 ainda precisa tornar `src/config/firebase.js` funcional. Como módulos futuros de autenticação/repository importarão essa configuração durante o bootstrap, variáveis de ambiente precisam estar carregadas antes da árvore de rotas.
7. Não existem dependências ou scripts de teste. O plano permite modificar `package.json` nos Passos 2 e 12; a infraestrutura pode ser testada agora com Supertest, deixando a consolidação da suíte para o Passo 12.

O Passo 2 não deve implementar autenticação, usuário ou Firebase. Deve apenas deixar pontos de integração corretos para o Passo 3.

### 3. Solução proposta

#### 3.1 Separar aplicação e processo

Criar `src/app.js` para configurar e exportar `app`. Manter `src/server.js` responsável somente por:

- carregar ambiente antes de importar `app`;
- ler/validar a porta;
- executar `app.listen`;
- registrar falha de inicialização e encerrar com código diferente de zero.

Essa separação permite que testes importem `app` sem abrir socket e mantém o bootstrap previsível.

#### 3.2 Ordem dos middlewares

A ordem recomendada em `app.js` é:

1. CORS.
2. `express.json({ limit: '1mb' })`.
3. Health check público `GET /`.
4. Router principal em `/api`.
5. Middleware `notFound`.
6. Middleware `errorMiddleware`.

O 404 deve vir depois de todas as rotas. O error handler deve ser o último middleware, pois recebe erros encaminhados por `next(error)`.

#### 3.3 CORS por ambiente

Usar `CORS_ORIGIN` do Passo 1 como lista separada por vírgulas, removendo espaços. Em desenvolvimento, o exemplo deve conter `http://localhost:5173`. Requisições sem `Origin` devem continuar permitidas para testes, `curl`, ferramentas internas e comunicação servidor-servidor.

CORS é uma política de navegador, não autenticação. O backend continuará dependendo do token Firebase no Passo 3.

#### 3.4 Contrato de erro

Criar `AppError` para erros esperados com:

- `statusCode`: status HTTP;
- `code`: identificador estável para o frontend;
- `message`: descrição segura;
- `details`: informações opcionais de validação;
- `isOperational`: diferencia erro conhecido de falha inesperada.

O contrato externo deve ser:

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Rota não encontrada."
  }
}
```

`details` só aparece quando definido e seguro. `stack`, credenciais, payload completo e mensagens internas do Firebase não devem ser retornados.

#### 3.5 Casos especiais tratados centralmente

- `AppError`: preservar status, código, mensagem e detalhes.
- JSON malformado de `express.json`: responder `400 INVALID_JSON`.
- Corpo maior que o limite: responder `413 PAYLOAD_TOO_LARGE`.
- Erro CORS gerado pelo callback: responder `403 CORS_ORIGIN_DENIED`.
- Erro desconhecido: registrar no servidor e responder `500 INTERNAL_SERVER_ERROR`.

No Express 4, exceções/rejeições de handlers assíncronos não são encaminhadas automaticamente em todos os casos. Criar um `asyncHandler(fn)` pequeno evita repetição de `try/catch` nas futuras rotas/controllers. Seu uso começa nos passos seguintes; o Passo 2 pode incluí-lo e testá-lo com uma rota exclusiva do ambiente de teste, ou adiar sua validação até o primeiro controller assíncrono.

### 4. Funções e componentes envolvidos

#### `create/configure app` — proposta em `src/app.js`

- **Responsabilidade:** construir a aplicação Express e ordenar middlewares/rotas.
- **Entrada:** configuração carregada em `process.env`, principalmente `CORS_ORIGIN`.
- **Processamento:** cria `express()`, configura CORS, JSON, health check, `/api`, 404 e error handler.
- **Saída:** instância `app` exportada.
- **Integrações:** `cors`, `routes/index.js`, `notFound.js`, `error.js`.
- **Regra importante:** não deve chamar `listen`.

#### Bootstrap — existente em `src/server.js`, a modificar

- **Responsabilidade:** iniciar o processo HTTP.
- **Entrada:** `PORT`, com padrão `3001` consistente com `.env.example` e frontend.
- **Processamento:** carrega `dotenv`, importa `app`, valida porta e chama `listen`.
- **Saída:** servidor escutando; log de inicialização.
- **Integrações:** `app.js`.
- **Regra importante:** erro fatal de configuração deve impedir o processo de subir.

#### Health check — proposto em `src/app.js`

- **Responsabilidade:** indicar que o processo HTTP está respondendo.
- **Entrada:** `GET /`.
- **Processamento:** nenhum acesso a banco neste passo.
- **Saída:** status `200` e JSON estável, por exemplo `{ "data": { "status": "ok" } }`.
- **Integrações:** nenhuma.
- **Regra importante:** este é um liveness check, não uma garantia de conexão com Firestore. Um readiness check poderá ser criado separadamente se houver necessidade operacional.

#### `AppError` — proposta em `src/errors/AppError.js`

- **Responsabilidade:** representar falhas conhecidas de domínio/HTTP.
- **Entrada:** `statusCode`, `code`, `message`, `details?`.
- **Processamento:** estende `Error`, preserva stack no servidor e marca erro operacional.
- **Saída:** objeto que pode ser passado a `next(error)` ou lançado.
- **Integrações:** `notFound`, `errorMiddleware` e futuros services/controllers.
- **Regra importante:** o código deve ser estável e não depender do texto da mensagem.

#### `notFound` — proposta em `src/middlewares/notFound.js`

- **Responsabilidade:** converter qualquer requisição não atendida em erro conhecido.
- **Entrada:** `req`, `res`, `next`.
- **Processamento:** cria `AppError(404, 'ROUTE_NOT_FOUND', ...)`, opcionalmente incluindo método/caminho em detalhes seguros.
- **Saída:** chama `next(error)`; não responde diretamente.
- **Integrações:** `AppError`, `errorMiddleware`.
- **Regra importante:** deve ser registrado depois de `/api`.

#### `errorMiddleware` — existente em `src/middlewares/error.js`, a modificar

- **Responsabilidade:** produzir a única resposta de erro da aplicação.
- **Entrada:** `error`, `req`, `res`, `next`.
- **Processamento:** classifica o erro, seleciona status/code/message/details, registra falhas inesperadas e verifica `res.headersSent`.
- **Saída:** resposta JSON padronizada ou `next(error)` se headers já foram enviados.
- **Integrações:** Express e `AppError`.
- **Regra importante:** quatro argumentos são obrigatórios mesmo que `next` só seja usado em `headersSent`.

#### `asyncHandler` — proposta em `src/utils/asyncHandler.js`

- **Responsabilidade:** adaptar handlers assíncronos ao Express 4.
- **Entrada:** função `async (req, res, next)`.
- **Processamento:** resolve a Promise e encaminha rejeição para `next`.
- **Saída:** middleware Express.
- **Integrações:** futuros controllers/routes.
- **Regra importante:** não deve engolir nem reformatar o erro; isso pertence ao error middleware.

#### Router principal — existente em `src/routes/index.js`, a modificar minimamente

- **Responsabilidade:** agregar routers de domínio sob `/api`.
- **Entrada:** requisições já processadas por CORS/JSON.
- **Processamento:** no Passo 2 pode oferecer um endpoint simples de confirmação ou apenas exportar o router vazio; no Passo 3 montará usuários e `/me`.
- **Saída:** resposta de uma rota ou propagação para 404.
- **Integrações:** `app.js` e routers futuros.
- **Regra importante:** não colocar 404/error handler dentro deste router, pois esses comportamentos são globais.

### 5. Arquivos envolvidos

| Classificação | Caminho | Situação atual | Responsabilidade prevista | Etapa |
|---|---|---|---|---|
| MODIFICAR | `backend/functions/src/server.js` | Existe, incompleto e não executável | Reduzir ao bootstrap com `dotenv`, porta e `listen` | 1 |
| CRIAR | `backend/functions/src/app.js` | Não existe | Construir/exportar a aplicação Express | 2–5 |
| MODIFICAR | `backend/functions/src/routes/index.js` | Existe, router vazio com TODOs do Passo 3 | Preservar agregador e garantir export compatível com `app.js` | 3 |
| MODIFICAR | `backend/functions/src/middlewares/error.js` | Existe, vazio e com assinatura incorreta | Centralizar classificação, log e resposta de erros | 5 |
| CRIAR | `backend/functions/src/middlewares/notFound.js` | Não existe | Encaminhar rotas desconhecidas como `AppError` | 4 |
| CRIAR | `backend/functions/src/errors/AppError.js` | Diretório não existe | Tipo comum para falhas operacionais | 4 |
| CRIAR | `backend/functions/src/utils/asyncHandler.js` | Diretório não existe | Encaminhar rejeições assíncronas no Express 4 | 6 |
| MODIFICAR | `backend/functions/package.json` | Sem testes | Adicionar scripts/ferramentas de integração quando o Passo 2 for testado | 7 |
| CRIAR | `backend/functions/tests/http/app.test.js` | Não existe | Testar health, 404, JSON, payload, CORS e 500 | 7 |
| REUTILIZAR | `backend/functions/.env.example` | Existe com `PORT` e credencial, mas sem `CORS_ORIGIN` | Fonte de `PORT`; deve receber `CORS_ORIGIN` no Passo 1 | 1–2 |
| REUTILIZAR | `backend/functions/src/config/firebase.js` | Existe, incompleto | Dependência indireta futura; deve estar concluído no Passo 1 | 1 |

Não é necessário alterar controllers, services, repositories ou `auth.js` no Passo 2.

### 6. Diagrama de implementação

```mermaid
flowchart TD
    ENV[.env carregado no bootstrap] --> SERVER[src/server.js]
    SERVER -->|importa| APP[src/app.js]
    SERVER -->|listen PORT| HTTP[Servidor HTTP]

    APP --> CORS[CORS por allowlist]
    CORS --> JSON[express.json limite 1mb]
    JSON --> HEALTH[GET / health check]
    JSON --> API[router em /api]
    HEALTH --> SUCCESS[Resposta 200]
    API --> ROUTE{Rota encontrada?}
    ROUTE -->|sim| HANDLER[Handler/controller]
    ROUTE -->|não| NOTFOUND[notFound]
    HANDLER -->|next erro / rejeição| ERROR[errorMiddleware]
    NOTFOUND --> APPERROR[AppError 404]
    APPERROR --> ERROR
    JSON -->|JSON inválido / limite| ERROR
    CORS -->|origem negada| ERROR
    ERROR --> KNOWN{Erro conhecido?}
    KNOWN -->|sim| SAFE[status + code + mensagem segura]
    KNOWN -->|não| INTERNAL[log interno + 500 genérico]
```

### 7. Passo a passo de implementação

Os blocos abaixo são referências propostas para a futura implementação. Eles não foram aplicados ao código.

#### Passo 1 — Preparar o bootstrap e a configuração do ambiente

**Arquivos:** `backend/functions/src/server.js`, `backend/functions/.env.example` (este último pertence ao Passo 1 do plano).

Carregar `dotenv` antes de importar `app`. Validar `PORT` como inteiro entre 1 e 65535. Usar `3001`, não `3000`, para permanecer consistente com o README, `.env.example` e `VITE_API_URL`.

```js
// src/server.js — exemplo proposto
require('dotenv').config();

const { app } = require('./app');

const rawPort = process.env.PORT || '3001';
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser um número inteiro entre 1 e 65535.');
}

app.listen(port, () => {
  console.log(`API disponível na porta ${port}.`);
});
```

O Passo 1 deve fornecer ao menos:

```env
PORT=3001
CORS_ORIGIN=http://localhost:5173
GOOGLE_APPLICATION_CREDENTIALS=./src/config/credentials/serviceAccountKey.json
CLINIC_TIMEZONE=America/Sao_Paulo
```

#### Passo 2 — Criar a aplicação Express sem abrir porta

**Arquivo:** novo `backend/functions/src/app.js`.

Construir a instância, configurar CORS e limitar JSON. A allowlist deve ser calculada uma vez no bootstrap. Origem ausente é válida; origem presente e não autorizada vira erro operacional.

```js
// src/app.js — exemplo proposto
const express = require('express');
const cors = require('cors');
const { router } = require('./routes');
const { AppError } = require('./errors/AppError');
const { notFound } = require('./middlewares/notFound');
const { errorMiddleware } = require('./middlewares/error');

const app = express();
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'Origem não permitida.'));
  },
}));

app.use(express.json({ limit: '1mb' }));

app.get('/', (req, res) => {
  return res.status(200).json({ data: { status: 'ok' } });
});

app.use('/api', router);
app.use(notFound);
app.use(errorMiddleware);

module.exports = { app };
```

Decisão necessária durante a implementação: se `CORS_ORIGIN` vazio deve falhar no bootstrap ou negar somente requisições de navegador. A recomendação é falhar cedo fora de `test`, pois um backend aparentemente saudável mas inacessível ao frontend gera diagnóstico ruim.

#### Passo 3 — Preservar o router como agregador da API

**Arquivo:** `backend/functions/src/routes/index.js`.

Não implementar `/me` ou usuários ainda. Remover somente TODOs que impeçam o carregamento e manter o contrato de exportação usado por `app.js`. Um endpoint `/api` é opcional; se adotado, deve ter propósito claro e não duplicar o health check.

```js
// src/routes/index.js — estado mínimo do Passo 2
const { Router } = require('express');

const router = Router();

module.exports = { router };
```

No Passo 3, os routers protegidos serão adicionados aqui. O middleware global de erros continua em `app.js`.

#### Passo 4 — Criar `AppError` e o middleware de rota inexistente

**Arquivos:** novos `src/errors/AppError.js` e `src/middlewares/notFound.js`.

Manter o tipo simples, sem dependência externa. A mensagem de rota não encontrada pode ser genérica; método e `originalUrl` podem entrar em `details` se isso for considerado seguro.

```js
// src/errors/AppError.js — exemplo proposto
class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, AppError);
  }
}

module.exports = { AppError };
```

```js
// src/middlewares/notFound.js — exemplo proposto
const { AppError } = require('../errors/AppError');

function notFound(req, res, next) {
  return next(new AppError(
    404,
    'ROUTE_NOT_FOUND',
    'Rota não encontrada.',
    { method: req.method, path: req.originalUrl },
  ));
}

module.exports = { notFound };
```

#### Passo 5 — Implementar a classificação central de erros

**Arquivo:** `backend/functions/src/middlewares/error.js`.

Usar quatro argumentos. Tratar erros produzidos pelo body parser antes do fallback 500. Não retornar `error.message` de falha inesperada. Logar contexto mínimo (método, URL, code e stack), evitando body, token e dados pessoais.

```js
// src/middlewares/error.js — exemplo proposto
const { AppError } = require('../errors/AppError');

function normalizeError(error) {
  if (error instanceof AppError) return error;

  if (error?.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'O corpo da requisição contém JSON inválido.');
  }

  if (error?.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'O corpo da requisição excede o limite permitido.');
  }

  return new AppError(500, 'INTERNAL_SERVER_ERROR', 'Erro interno do servidor.');
}

function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error);

  const normalized = normalizeError(error);

  if (!error?.isOperational) {
    console.error('Erro inesperado na API', {
      method: req.method,
      path: req.originalUrl,
      stack: error?.stack,
    });
  }

  const payload = {
    error: {
      code: normalized.code,
      message: normalized.message,
    },
  };

  if (normalized.details !== undefined) {
    payload.error.details = normalized.details;
  }

  return res.status(normalized.statusCode).json(payload);
}

module.exports = { errorMiddleware, normalizeError };
```

`normalizeError` pode ser exportada para teste unitário, embora o comportamento principal deva ser verificado por HTTP.

#### Passo 6 — Preparar handlers assíncronos para os próximos passos

**Arquivo:** novo `backend/functions/src/utils/asyncHandler.js`.

O wrapper deve apenas encaminhar rejeições. Isso permite que controllers futuros lancem `AppError` sem repetir `try/catch` apenas para chamar `next`.

```js
// src/utils/asyncHandler.js — exemplo proposto
function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    return Promise.resolve(handler(req, res, next)).catch(next);
  };
}

module.exports = { asyncHandler };
```

Exemplo de integração futura, não pertencente a uma rota de produção deste passo:

```js
router.get('/example', asyncHandler(async () => {
  throw new AppError(409, 'EXAMPLE_CONFLICT', 'Exemplo de conflito.');
}));
```

#### Passo 7 — Adicionar testes de integração proporcionais ao Passo 2

**Arquivos:** `backend/functions/package.json` e novo `backend/functions/tests/http/app.test.js`.

Adicionar um runner compatível com CommonJS e Supertest. Uma opção simples é `node --test` (disponível conforme versão do Node definida pela equipe) mais `supertest`, reduzindo dependências. Se a versão de Node não for padronizada, definir `engines.node` antes.

```json
{
  "engines": { "node": ">=20" },
  "scripts": {
    "test": "node --test",
    "test:http": "node --test tests/http/*.test.js"
  },
  "devDependencies": {
    "nodemon": "^3.0.1",
    "supertest": "^7.0.0"
  }
}
```

Exemplo mínimo de teste:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../../src/app');

test('GET / responde o health check', async () => {
  const response = await request(app).get('/').expect(200);
  assert.deepEqual(response.body, { data: { status: 'ok' } });
});

test('rota desconhecida usa o contrato de erro', async () => {
  const response = await request(app).get('/nao-existe').expect(404);
  assert.equal(response.body.error.code, 'ROUTE_NOT_FOUND');
});
```

Para testar CORS, definir `CORS_ORIGIN` antes de importar `app`, ou expor uma função `createApp(config)` caso a equipe prefira configuração injetável. Para este projeto pequeno, definir ambiente antes do import e limpar cache entre cenários é suficiente; `createApp` só vale a abstração se os testes mostrarem necessidade.

### 8. Regras e cuidados

- **Passo 1 deve vir primeiro:** `PORT` e `CORS_ORIGIN` precisam existir no exemplo de ambiente; credenciais Firebase devem falhar cedo quando módulos Firebase forem carregados.
- **Carregamento do ambiente:** `dotenv.config()` precisa ocorrer antes de importar a árvore que eventualmente alcançará `config/firebase.js`. Manter também `dotenv` no módulo Firebase é redundante, mas tolerável; a recomendação é centralizar no bootstrap e documentar que scripts isolados também devem carregar ambiente.
- **Health check:** não deve consultar Firestore em cada chamada. Isso evita custo e mantém liveness separado de readiness.
- **CORS:** permitir `*` não é adequado ao frontend autenticado do MVP. Ao mesmo tempo, CORS não substitui autenticação.
- **JSON:** o limite precisa existir antes das rotas e erros do parser precisam chegar ao error handler.
- **Error handler:** a assinatura de quatro argumentos não é opcional no Express 4.
- **Erros assíncronos:** futuros controllers devem usar `asyncHandler` ou `try/catch(next)`; rejeição não encaminhada pode causar resposta pendente ou falha do processo.
- **Logs:** não registrar `Authorization`, service account, senha, CPF, corpo completo ou observações clínicas.
- **Mensagens externas:** frontend deve reagir a `error.code`, nunca comparar texto traduzível de `message`.
- **`headersSent`:** encaminhar ao handler padrão do Express para evitar tentativa de enviar duas respostas.
- **Status:** usar 400 para JSON malformado, 403 para origem de navegador negada, 404 para rota desconhecida, 413 para tamanho e 500 para falha inesperada.
- **Inicialização fatal:** porta inválida ou configuração essencial ausente deve encerrar o processo; não deve virar resposta HTTP porque o servidor ainda não está operacional.
- **Escopo:** autenticação e `/api/me` pertencem ao Passo 3 e não devem ser antecipados nesta implementação.

### 9. Validação da solução

#### Testes automatizados necessários

1. `GET /` retorna `200` e o envelope de sucesso definido.
2. `GET /rota-inexistente` retorna `404`, `ROUTE_NOT_FOUND` e nenhum stack.
3. Requisição com JSON malformado retorna `400 INVALID_JSON` no contrato padrão.
4. Corpo maior que `1mb` retorna `413 PAYLOAD_TOO_LARGE`.
5. `Origin` presente na allowlist recebe headers CORS corretos.
6. `Origin` fora da allowlist retorna `403 CORS_ORIGIN_DENIED`.
7. Requisição sem `Origin` continua funcional.
8. Uma rota de teste que lança `AppError` preserva status, code, message e details.
9. Uma rota de teste que lança `Error` retorna `500 INTERNAL_SERVER_ERROR` sem mensagem interna/stack.
10. Rejeição assíncrona envolvida por `asyncHandler` chega ao error handler.
11. Importar `src/app.js` não abre porta nem mantém o processo de teste ativo.

#### Verificações manuais

```bash
cd backend/functions
npm start
```

Em outro terminal:

```bash
curl -i http://localhost:3001/
curl -i http://localhost:3001/api/nao-existe
curl -i -H 'Content-Type: application/json' --data '{' http://localhost:3001/api/nao-existe
curl -i -H 'Origin: http://localhost:5173' http://localhost:3001/
curl -i -H 'Origin: https://origem-invalida.example' http://localhost:3001/
```

#### Critérios de conclusão

- O servidor inicia na porta configurada e falha claramente com porta inválida.
- Importar `app` não abre servidor.
- Health, 404, parser, CORS e falhas inesperadas possuem comportamento testado.
- Toda resposta de erro tem `{ error: { code, message, details? } }`.
- Nenhuma resposta 500 expõe informação interna.
- `notFound` e `errorMiddleware` estão depois das rotas e nesta ordem.
- O router está pronto para receber autenticação e domínios nos passos seguintes.
- Nenhum código do Passo 3 foi antecipado.

### 10. Referências e pendências

#### Referência arquitetural

- Plano principal: `.plans/2026-11-24-mvp-clinica-medica.md`.
- Seções utilizadas: Passos 1 e 2, arquitetura atual, decisões de segurança, estratégia de testes e contratos de erro.

#### Pendências não bloqueantes

1. **Versão do Node:** `package.json` não define `engines`. Confirmar Node 20+ permite usar `node:test` de forma consistente; caso contrário, adotar Vitest/Jest no Passo 12.
2. **Política quando `CORS_ORIGIN` estiver ausente:** recomendação de falhar cedo fora de testes, mas o plano não fixa esse comportamento.
3. **Formato de log:** o projeto não possui logger estruturado. `console.error` com metadados seguros é suficiente para o MVP; biblioteca de logging só deve ser adicionada se houver requisito operacional.
4. **Readiness check:** não necessário no MVP local. Se houver deploy com orquestrador, criar endpoint separado que valide dependências com timeout e sem expor detalhes.
5. **Encerramento gracioso:** `SIGTERM`/`SIGINT` é útil em produção, mas não é requisito do Passo 2. Pode ser incluído quando o ambiente de deploy for definido.

#### Divergência encontrada na documentação do template

O comentário atual de `src/middlewares/error.js` diz que o middleware recebe três parâmetros. Para ser reconhecido como error handler pelo Express 4, ele deve receber quatro: `error, req, res, next`. A implementação deve seguir o comportamento do framework e atualizar esse comentário.
