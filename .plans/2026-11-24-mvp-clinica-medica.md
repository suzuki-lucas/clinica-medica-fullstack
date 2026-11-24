# Plano: MVP do Sistema de Clínica Médica

## 1. Objetivo

Construir um MVP interno para a equipe de uma clínica médica, com autenticação via Firebase, API REST em Node.js/Express, persistência no Cloud Firestore e frontend básico em React/Vite.

O maior esforço será concentrado no backend: separação em routes, controllers, services e repositories; regras de negócio; relacionamentos; autenticação; validações; contratos HTTP; integridade dos dados e testes. O frontend deverá permitir executar os fluxos essenciais sem buscar acabamento visual avançado.

Este documento é somente o contrato de implementação. Nenhum código de produção é implementado nesta etapa.

## 2. Contexto e problema

O repositório é um template didático full-stack ainda não implementado: os arquivos existentes contêm TODOs e retornos provisórios. A estrutura definida nos READMEs deve ser preservada:

- backend CommonJS em `backend/functions`, usando Express, Firebase Admin SDK e arquitetura `route -> controller -> service -> repository -> Firestore`;
- frontend React 18/Vite em `frontend`, com React Router, Context API, Firebase Authentication e Axios;
- token Firebase obtido no frontend e enviado como `Bearer token` à API;
- dados de perfil e domínio armazenados no Firestore;
- interface simples, responsiva e sem biblioteca visual obrigatória.

O sistema será usado somente pela equipe. Recepcionistas e médicos podem entrar, mas pacientes não possuem acesso. A clínica precisa manter pacientes, médicos, especialidades e consultas e executar os respectivos fluxos administrativos.

## 3. Requisitos identificados

### 3.1 Escopo funcional obrigatório

- Login e logout de usuários internos.
- Página inicial após autenticação.
- CRUD de pacientes.
- CRUD de médicos.
- CRUD de especialidades.
- Agendamento e edição de consultas.
- Cancelamento lógico de consultas, preservando o registro com `status = "cancelada"`.
- Listagem e visualização detalhada de pacientes, médicos, especialidades e consultas.
- Telas: login, início, pacientes, médicos, especialidades e consultas.
- Frontend básico suficiente para consumir todos os fluxos do MVP.

### 3.2 Entidades e persistência proposta

| Coleção | Campos persistidos | Observações |
|---|---|---|
| `users` | `id`, `name`, `email`, `role`, `doctorId?`, `createdAt`, `updatedAt` | `id` igual ao UID do Firebase Auth. Não persistir senha. `role`: inicialmente `receptionist` ou `doctor`. |
| `patients` | `id`, `name`, `cpf`, `birthDate`, `email`, `phone`, `address`, `createdAt`, `updatedAt` | CPF normalizado somente com dígitos e único. Endereço será texto simples no MVP. |
| `specialties` | `id`, `name`, `normalizedName`, `createdAt`, `updatedAt` | Nome obrigatório e único sem diferenciar maiúsculas/acentuação conforme normalização definida na implementação. |
| `doctors` | `id`, `crm`, `name`, `specialtyId`, `phone`, `email`, `userId?`, `createdAt`, `updatedAt` | CRM normalizado e único; `specialtyId` obrigatório; `userId` opcional para vincular login. |
| `appointments` | `id`, `patientId`, `doctorId`, `date`, `time`, `startsAt`, `status`, `notes`, `scheduledByUserId?`, `createdAt`, `updatedAt`, `cancelledAt?`, `cancelledByUserId?` | `status`: `scheduled` ou `cancelled`. `startsAt` facilita ordenação e conflito; data/hora usam o fuso da clínica. |

### 3.3 Relacionamentos

- Uma especialidade possui vários médicos; cada médico referencia uma especialidade por `specialtyId`.
- Um médico possui várias consultas; cada consulta referencia um médico por `doctorId`.
- Um paciente possui várias consultas; cada consulta referencia um paciente por `patientId`.
- Opcional incluído no modelo: um médico pode referenciar um usuário (`userId`) e o usuário pode referenciar o médico (`doctorId`).
- Opcional incluído no modelo: a consulta registra quem a agendou (`scheduledByUserId`), obtido do token, sem aceitar livremente esse valor do cliente.

O Firestore não oferece chaves estrangeiras. A camada de service será responsável por validar referências e impedir operações que deixem dados inconsistentes.

### 3.4 Regras de escopo

- Paciente não cria conta e não acessa o sistema.
- Todas as rotas de negócio são protegidas.
- Não haverá cadastro público de usuário na tela de login.
- A senha é credencial exclusiva do Firebase Authentication e não integra o documento `users` nem respostas da API.
- Exclusão física de consulta não será exposta no MVP; cancelamento é a operação de negócio.
- Paginação avançada, prontuário, prescrição, convênios, pagamentos, notificações e agenda recorrente estão fora do MVP.

## 4. Arquitetura atual relevante

### 4.1 Backend confirmado

- `src/server.js`: inicialização do Express, ainda com TODOs e referência a `app` não definido.
- `src/config/firebase.js`: ponto único do Admin SDK; ainda exporta `db` e `auth` nulos.
- `src/routes/index.js` e `src/routes/users.js`: composição das rotas, ainda incompleta.
- `src/controllers/UserController.js`: tradução HTTP, ainda provisória.
- `src/services/UserService.js`: regras de usuário, ainda provisórias.
- `src/repositories/UserRepository.js`: acesso Firestore, ainda provisório.
- `src/middlewares/auth.js` e `src/middlewares/error.js`: autenticação e erros, ainda provisórios.
- Dependências atuais suficientes para o núcleo: Express, CORS, dotenv, Firebase Admin. Não há ferramenta de teste nem biblioteca de validação instaladas.

### 4.2 Frontend confirmado

- `src/routes/index.jsx`: local para rotas públicas e protegidas, ainda incompleto.
- `src/contexts/AuthContext.jsx`, `AuthProvider.jsx` e `hooks/useAuth.js`: base da autenticação, ainda incompleta.
- `src/services/firebase.js` e `api.js`: inicialização Firebase e cliente Axios, ainda incompletos.
- `src/pages/Login`, `Register` e `Dashboard`: páginas base provisórias. Como o sistema é interno, `Register` não será publicado na navegação do MVP.
- `src/components/Button`, `LoginForm` e `RegisterForm`: componentes base provisórios.
- Não existem páginas, services ou componentes dos domínios clínicos.

### 4.3 Convenções a preservar

- JavaScript, sem migração para TypeScript neste MVP.
- CommonJS no backend e ES Modules no frontend.
- Controllers enxutos, regras nos services e acesso ao Firestore somente nos repositories.
- Rotas REST sob `/api`.
- CSS simples, inline ou em arquivo ao lado do componente.
- IDs gerados pelo Firestore para entidades de domínio; UID do Firebase Auth para usuários.

## 5. Estratégia proposta

### 5.1 Fundação

Primeiro completar a infraestrutura existente: configuração segura do Firebase, Express, CORS restrito por ambiente, parsing JSON, health check, autenticação, erro padronizado e cliente Axios. Adotar um erro de aplicação com `statusCode`, `code`, `message` e `details` para evitar decisões frágeis baseadas em texto no controller.

### 5.2 Autenticação e usuários

O Firebase Authentication valida email e senha no navegador. O frontend envia o ID token em toda chamada. O backend verifica o token com Firebase Admin, carrega o perfil `users/{uid}` e popula `req.user` com UID, email, role e eventual vínculo médico.

Para um MVP interno, contas deverão ser provisionadas por administrador no Firebase Console e ter seu perfil criado no Firestore por script/processo administrativo documentado. Como alternativa posterior, poderá existir endpoint administrativo de criação de usuários. Não será permitida autoinscrição pública.

### 5.3 Domínios clínicos

Para cada domínio, criar a cadeia completa repository/service/controller/routes. Os services concentrarão normalização, validação, unicidade, existência de relações, conflitos de agenda e restrições de exclusão. Repositories conterão somente operações Firestore e queries.

Listagens aceitarão filtros simples e limites conservadores. Para o MVP, a API poderá retornar `{ data, count }`; paginação por cursor pode ser adicionada quando o volume justificar, mas os contratos já evitarão respostas sem envelope.

### 5.4 Consistência no Firestore

- Unicidade de CPF, CRM e especialidade deve ser garantida por documentos auxiliares/transações (por exemplo `uniqueKeys/{tipo:valor}`), não apenas por uma query seguida de escrita, que sofre condição de corrida.
- Agendamento deve usar transação e uma chave de slot determinística (`doctorId + startsAt`) em coleção auxiliar, liberada apenas se a consulta for cancelada ou remarcada.
- Atualização de consulta com mudança de horário/médico deve trocar o slot de modo atômico.
- Exclusão de paciente, médico ou especialidade com referências ativas deve retornar `409 Conflict`; não haverá cascade delete no MVP.
- Exclusão de médico também deverá ser bloqueada se houver usuário vinculado, até que o vínculo seja removido explicitamente.

### 5.5 Frontend básico

Implementar shell autenticado com cabeçalho/menu e logout, dashboard com atalhos e uma página por domínio. Cada página poderá reunir tabela, formulário modal/seção e painel de detalhes. Services por domínio encapsularão os endpoints. Estados mínimos: carregando, erro, vazio, confirmação de exclusão/cancelamento e sucesso.

## 6. Fluxo da solução com Diagrama de implementação

```mermaid
flowchart LR
    U[Usuário interno] --> FE[React + Vite]
    FE --> FA[Firebase Authentication]
    FA -->|ID token| FE
    FE -->|Authorization: Bearer token| RT[Express Routes]
    RT --> AM[Auth Middleware]
    AM --> CT[Controllers]
    CT --> SV[Services / regras de negócio]
    SV --> RP[Repositories]
    RP --> FS[(Cloud Firestore)]
    AM --> FS
    SV --> EH[Erros padronizados]
    EH --> FE
```

```mermaid
erDiagram
    USER o|--o| DOCTOR : "login opcional"
    USER ||--o{ APPOINTMENT : "agenda opcionalmente"
    SPECIALTY ||--o{ DOCTOR : possui
    DOCTOR ||--o{ APPOINTMENT : atende
    PATIENT ||--o{ APPOINTMENT : possui

    USER {
      string id PK
      string name
      string email
      string role
      string doctorId FK
    }
    PATIENT {
      string id PK
      string name
      string cpf UK
      date birthDate
      string email
      string phone
      string address
    }
    SPECIALTY {
      string id PK
      string name UK
    }
    DOCTOR {
      string id PK
      string crm UK
      string name
      string specialtyId FK
      string phone
      string email
      string userId FK
    }
    APPOINTMENT {
      string id PK
      string patientId FK
      string doctorId FK
      date date
      string time
      timestamp startsAt
      string status
      string notes
      string scheduledByUserId FK
    }
```

## 7. Etapas de implementação

### Passo 1 — Configurar o projeto Firebase e os ambientes

**Objetivo:** preparar um projeto Firebase reproduzível e seguro para desenvolvimento.

**Arquivos envolvidos:** `frontend/.env.example` (criar no local correto), `backend/functions/.env.example` (criar no local correto), `.gitignore` (modificar), `backend/functions/src/config/firebase.js` (modificar), documentação raiz (modificar).

**Alterações esperadas:**

1. Criar projeto no Firebase Console e registrar um aplicativo Web.
2. Ativar Authentication com provedor Email/Senha.
3. Criar banco Cloud Firestore na região escolhida para o projeto.
4. Gerar service account somente para desenvolvimento local, guardar em `backend/functions/src/config/credentials/serviceAccountKey.json` e garantir que credenciais estejam ignoradas.
5. Criar `frontend/.env` a partir do exemplo com `VITE_FIREBASE_*` e `VITE_API_URL`.
6. Criar `backend/functions/.env` a partir do exemplo com `PORT`, `GOOGLE_APPLICATION_CREDENTIALS`, `CORS_ORIGIN` e `CLINIC_TIMEZONE=America/Sao_Paulo`.
7. Inicializar Admin SDK uma única vez, falhar cedo quando faltar configuração e exportar `db`/`auth` reais.
8. Documentar criação da primeira conta interna e do perfil `users/{uid}` sem registrar senha no Firestore.

**Dependências:** acesso ao Firebase Console e definição do projeto/ambiente.

**Regras/decisões:** credenciais reais nunca entram no Git; variáveis `VITE_*` não são segredos e servem apenas para configurar o cliente; a service account é segredo.

**Validações/testes:** iniciar a configuração com variáveis válidas; confirmar falha clara sem credencial; confirmar conexão ao Firestore e Auth; verificar `git status` para garantir ausência da chave.

**Critério de conclusão:** frontend e backend conseguem inicializar seus SDKs contra o mesmo projeto sem expor credenciais administrativas.

### Passo 2 — Completar a infraestrutura HTTP e o padrão de erros

**Objetivo:** tornar a API executável, segura e consistente.

**Arquivos envolvidos:** `server.js`, `routes/index.js`, `middlewares/error.js`; novos `middlewares/notFound.js`, `errors/AppError.js` e utilitário assíncrono, se necessário.

**Alterações esperadas:** inicializar Express; configurar JSON com limite; CORS por ambiente; health check; montar `/api`; middleware 404 e error handler no final; separar `app` de `listen` em `app.js` para testes sem abrir porta; padronizar resposta `{ error: { code, message, details? } }`.

**Dependências:** Passo 1.

**Regras/decisões:** detalhes internos e stack não são enviados em produção; erros conhecidos preservam status e código; erros inesperados retornam 500.

**Validações/testes:** health check 200, JSON inválido 400, rota inexistente 404, CORS permitido/bloqueado e erro inesperado 500.

**Critério de conclusão:** servidor inicia e todas as respostas de erro seguem um contrato previsível.

### Passo 3 — Implementar autenticação, autorização básica e perfil do usuário

**Objetivo:** proteger todos os dados clínicos e representar recepcionistas/médicos.

**Arquivos envolvidos:** `middlewares/auth.js`, arquivos existentes de usuário nas quatro camadas, `routes/index.js`, novos `middlewares/authorize.js` e `scripts/createUser.js` ou documentação equivalente.

**Alterações esperadas:** validar header Bearer e `verifyIdToken`; carregar perfil do Firestore; rejeitar conta sem perfil/disabled; finalizar CRUD de perfil interno sem senha; expor `GET /api/me`; implementar autorização por role preparada para regras futuras; provisionar usuário interno de forma controlada.

**Dependências:** Passos 1 e 2.

**Regras/decisões:** `role` não é aceito de endpoints de autoatendimento; email/UID originam do Auth; médico autenticado pode ser ligado a `doctorId`; para o MVP, recepcionista e médico autenticados podem usar os CRUDs, salvo futura matriz de permissões.

**Validações/testes:** sem token 401; token inválido 401; perfil ausente 403; token/perfil válido 200; role inválida 403; senha nunca aparece em logs, documentos ou payloads.

**Critério de conclusão:** apenas usuário interno autenticado e com perfil válido acessa `/api/me` e rotas protegidas.

### Passo 4 — Implementar Especialidades

**Objetivo:** entregar CRUD completo da entidade que antecede médicos.

**Arquivos envolvidos:** novos `SpecialtyRepository.js`, `SpecialtyService.js`, `SpecialtyController.js`, `routes/specialties.js`; modificar `routes/index.js`.

**Alterações esperadas:** criar, listar, detalhar, atualizar e excluir; normalizar nome; garantir unicidade; bloquear exclusão quando houver médico vinculado; permitir filtro por nome.

**Dependências:** Passos 2 e 3.

**Regras/decisões:** nome obrigatório e único; atualização vazia é inválida; exclusão referenciada retorna 409.

**Validações/testes:** CRUD feliz; duplicidade; ID inexistente; payload inválido; especialidade com médico não pode ser excluída.

**Critério de conclusão:** endpoints de especialidade operam com integridade referencial e autenticação.

### Passo 5 — Implementar Pacientes

**Objetivo:** entregar CRUD completo de pacientes.

**Arquivos envolvidos:** novos `PatientRepository.js`, `PatientService.js`, `PatientController.js`, `routes/patients.js`; modificar `routes/index.js`.

**Alterações esperadas:** validações e normalizações; unicidade transacional de CPF; listar com filtros por nome/CPF; detalhar; atualizar; excluir somente sem consultas relacionadas.

**Dependências:** Passos 2 e 3.

**Regras/decisões:** nome, CPF, nascimento, telefone e endereço obrigatórios; email opcional, mas válido quando informado; nascimento não pode ser futuro; CPF deve ter formato/dígitos verificadores válidos; a API não expõe dados a pacientes.

**Validações/testes:** CPF inválido/duplicado; nascimento futuro; email inválido; normalização; CRUD feliz; bloqueio por consulta relacionada; não encontrado.

**Critério de conclusão:** pacientes são mantidos com CPF único e não podem ser removidos deixando consulta órfã.

### Passo 6 — Implementar Médicos e vínculo opcional com usuário

**Objetivo:** entregar CRUD de médicos ligado a especialidades e opcionalmente a login.

**Arquivos envolvidos:** novos `DoctorRepository.js`, `DoctorService.js`, `DoctorController.js`, `routes/doctors.js`; modificar repositories/services de usuário e `routes/index.js`.

**Alterações esperadas:** validar especialidade; garantir CRM único; filtros por nome, CRM e `specialtyId`; retornar detalhes da especialidade; criar/remover vínculo bidirecional usuário-médico de forma atômica; bloquear exclusão com consultas ou usuário vinculado.

**Dependências:** Passos 3 e 4.

**Regras/decisões:** CRM, nome, especialidade, telefone e email obrigatórios; email válido; `userId` opcional e único; usuário vinculado deve ter role `doctor`.

**Validações/testes:** CRM duplicado; especialidade inexistente; vínculo duplicado ou role incorreta; CRUD feliz; bloqueios de exclusão; filtros.

**Critério de conclusão:** médicos sempre referenciam especialidade válida e o vínculo de autenticação, quando usado, é consistente nos dois documentos.

### Passo 7 — Implementar Consultas e regras de agenda

**Objetivo:** entregar o núcleo do MVP: agendar, listar, detalhar, editar e cancelar consultas.

**Arquivos envolvidos:** novos `AppointmentRepository.js`, `AppointmentService.js`, `AppointmentController.js`, `routes/appointments.js`; modificar `routes/index.js`; criar estrutura auxiliar de slots no repository.

**Alterações esperadas:** validar médico/paciente; combinar `date` + `time` em `startsAt`; registrar usuário agendador; impedir choque de médico; listar com filtros por período, status, médico e paciente; enriquecer resposta com resumos de médico/paciente/especialidade; remarcação transacional; cancelamento idempotente ou erro de estado explícito.

**Dependências:** Passos 3, 5 e 6.

**Regras/decisões:** status inicial sempre `scheduled`; cliente não define auditoria; somente `scheduled -> cancelled`; consulta cancelada não volta a agendada no MVP; observações têm limite; datas seguem `CLINIC_TIMEZONE`; não agendar no passado; um médico não pode ter duas consultas no mesmo instante. Duração e conflito por intervalo ficam pendentes de confirmação.

**Validações/testes:** relações inexistentes; passado; conflito simultâneo; corrida concorrente; filtros; edição sem mudança de slot; remarcação; cancelamento; tentativa de editar/cancelar estado inválido.

**Critério de conclusão:** agenda preserva relações e impede duplo agendamento do médico de modo atômico.

### Passo 8 — Definir índices, regras de segurança e dados de desenvolvimento

**Objetivo:** tornar queries e configuração do Firestore reproduzíveis.

**Arquivos envolvidos:** novos `firebase.json`, `.firebaserc.example` ou instrução equivalente, `firestore.indexes.json`, `firestore.rules`, `backend/functions/scripts/seed.js`; modificar README.

**Alterações esperadas:** índices compostos exigidos por filtros/ordenação; regras Firestore negando acesso direto do cliente às coleções (o frontend usa API); seed idempotente para especialidades e registros de demonstração sem dados reais; documentar emuladores ou projeto de desenvolvimento.

**Dependências:** Passos 4 a 7.

**Regras/decisões:** frontend não consulta Firestore diretamente; dados seed são fictícios; `.firebaserc` real pode ficar fora do versionamento conforme política da equipe.

**Validações/testes:** deploy/validação das rules e indexes; cliente web não lê coleções diretamente; API Admin continua operando; seed repetido não duplica registros.

**Critério de conclusão:** esquema operacional, índices e segurança podem ser recriados em outro ambiente.

### Passo 9 — Completar autenticação e infraestrutura do frontend

**Objetivo:** permitir login/logout e consumo autenticado da API.

**Arquivos envolvidos:** `services/firebase.js`, `services/api.js`, `AuthContext.jsx`, `AuthProvider.jsx`, `useAuth.js`, `routes/index.jsx`, `App.jsx`, páginas Login/Dashboard e componentes base; novo `ProtectedRoute` e layout.

**Alterações esperadas:** inicializar Firebase client; login com email/senha; observar sessão; consultar `/me`; anexar token sem forçar refresh em toda requisição; logout; rota protegida; feedback de carregamento; remover/ocultar auto cadastro público; shell com menu das seis telas.

**Dependências:** Passos 1 a 3.

**Regras/decisões:** Firebase Auth é a fonte da sessão e `/me` a fonte do perfil/role; erro 401 encerra sessão; erro 403 não deve sempre deslogar porque pode ser autorização de recurso.

**Validações/testes:** login válido/inválido; restauração de sessão; token no header; logout; acesso não autenticado redireciona para login; perfil ausente exibe erro adequado.

**Critério de conclusão:** um usuário provisionado entra, navega por rotas protegidas e sai com segurança.

### Passo 10 — Implementar frontend básico dos cadastros

**Objetivo:** fornecer interface mínima para especialidades, pacientes e médicos.

**Arquivos envolvidos:** novos services e páginas de cada domínio, componentes compartilhados de formulário/lista/detalhes/confirmação; modificar rotas e dashboard.

**Alterações esperadas:** tabelas/listas; formulário de criação/edição; detalhes; exclusão com confirmação; seletor de especialidade do médico; busca básica; feedback de estado; apresentação amigável dos erros 400/404/409.

**Dependências:** Passos 4 a 6 e 9.

**Regras/decisões:** frontend replica validações simples para UX, mas backend permanece autoridade; CPF/telefone/data podem ser formatados sem alterar o valor normalizado enviado.

**Validações/testes:** todos os CRUDs via interface; estados vazio/carregando/erro; validações; bloqueios de integridade exibidos sem perder formulário.

**Critério de conclusão:** equipe mantém os três cadastros integralmente pelo navegador.

### Passo 11 — Implementar frontend básico de consultas

**Objetivo:** permitir gerenciar a agenda pelo navegador.

**Arquivos envolvidos:** novos `appointmentService.js`, página Consultas e componentes `AppointmentForm`, filtros, detalhes e confirmação de cancelamento; modificar dashboard/rotas.

**Alterações esperadas:** listar por período/status/médico/paciente; agendar usando seletores; editar; cancelar; ver detalhes e observações; mostrar conflito 409 de forma clara; atualizar lista após ação.

**Dependências:** Passos 7, 9 e 10.

**Regras/decisões:** não haverá calendário sofisticado no MVP; uma tabela/agenda ordenada por data/hora é suficiente; consulta cancelada fica visível e não editável.

**Validações/testes:** fluxo completo de agendamento; conflito; remarcação; cancelamento; filtros; tentativa de usar entidade removida/inexistente.

**Critério de conclusão:** todos os fluxos de consulta solicitados são utilizáveis pela interface.

### Passo 12 — Automatizar testes, revisar segurança e documentar execução

**Objetivo:** tornar o MVP verificável e entregável.

**Arquivos envolvidos:** package manifests; novos diretórios de testes backend/frontend; READMEs; possíveis configurações Vitest/Supertest/Firebase Emulator.

**Alterações esperadas:** adicionar ferramentas de teste; testes unitários de services; integração da API com emuladores; componentes/rotas críticas do frontend; scripts `test`, `test:unit`, `test:integration`; documentação de setup, seed, execução, endpoints e limitações.

**Dependências:** todos os passos anteriores.

**Regras/decisões:** nunca executar testes destrutivos contra produção; usar Firebase Emulator Suite ou projeto isolado; priorizar backend e regras críticas.

**Validações/testes:** suíte limpa; build frontend; smoke test manual ponta a ponta; auditoria de segredos; revisão dos critérios de aceite.

**Critério de conclusão:** outra pessoa consegue configurar, testar e executar o MVP seguindo somente a documentação.

## 8. Arquivos envolvidos

Os caminhos abaixo são estimativas baseadas na árvore atual. Arquivos propostos podem ser refinados durante a execução sem quebrar as responsabilidades definidas.

### 8.1 Arquivos existentes a modificar (confirmados)

| Operação | Caminho | Responsabilidade/motivo | Passos |
|---|---|---|---|
| MODIFICAR | `.gitignore` | Ignorar ambientes, credenciais e artefatos locais corretamente | 1 |
| MODIFICAR | `README.md` | Setup integrado, Firebase, execução e escopo | 1, 8, 12 |
| MODIFICAR | `backend/functions/package.json` | Scripts e dependências de validação/testes, se aprovadas | 2, 12 |
| MODIFICAR | `backend/functions/README.md` | Ambiente, API, seed, testes e contratos | 1, 8, 12 |
| MODIFICAR | `backend/functions/src/config/firebase.js` | Inicialização real do Admin SDK | 1 |
| MODIFICAR | `backend/functions/src/server.js` | Bootstrap/listen do servidor | 2 |
| MODIFICAR | `backend/functions/src/middlewares/auth.js` | Verificar token e carregar perfil | 3 |
| MODIFICAR | `backend/functions/src/middlewares/error.js` | Erro HTTP padronizado | 2 |
| MODIFICAR | `backend/functions/src/routes/index.js` | Montar todos os routers protegidos | 2–7 |
| MODIFICAR | `backend/functions/src/routes/users.js` | Contratos de usuário interno | 3 |
| MODIFICAR | `backend/functions/src/controllers/UserController.js` | HTTP do perfil de usuário | 3 |
| MODIFICAR | `backend/functions/src/services/UserService.js` | Regras de perfil/role/vínculo | 3, 6 |
| MODIFICAR | `backend/functions/src/repositories/UserRepository.js` | Persistência dos perfis e vínculo | 3, 6 |
| MODIFICAR | `frontend/package.json` | Scripts/dependências de testes, se aprovadas | 12 |
| MODIFICAR | `frontend/README.md` | Setup, rotas, uso e testes | 1, 12 |
| MODIFICAR | `frontend/src/App.jsx` e `main.jsx` | Providers e raiz da aplicação | 9 |
| MODIFICAR | `frontend/src/routes/index.jsx` | Rotas públicas/protegidas e domínios | 9–11 |
| MODIFICAR | `frontend/src/services/firebase.js` | Firebase client | 9 |
| MODIFICAR | `frontend/src/services/api.js` | Axios, token e erros de sessão | 9 |
| MODIFICAR | `frontend/src/contexts/AuthContext.jsx` | Contrato do contexto | 9 |
| MODIFICAR | `frontend/src/contexts/AuthProvider.jsx` | Sessão, login, logout e `/me` | 9 |
| MODIFICAR | `frontend/src/hooks/useAuth.js` | Acesso seguro ao contexto | 9 |
| MODIFICAR | `frontend/src/pages/Login/index.jsx` | Tela de login interno | 9 |
| MODIFICAR | `frontend/src/pages/Dashboard/index.jsx` | Início, atalhos e logout | 9–11 |
| MODIFICAR | `frontend/src/pages/Register/index.jsx` | Remover do fluxo público ou converter para administração futura | 9 |
| MODIFICAR | componentes base existentes | Reuso em login/formulários; eliminar duplicação | 9–10 |

### 8.2 Arquivos novos (propostos)

| Operação | Caminho/grupo | Responsabilidade | Passos |
|---|---|---|---|
| CRIAR | `backend/functions/.env.example` | Variáveis documentadas do backend | 1 |
| CRIAR | `frontend/.env.example` | Variáveis documentadas do frontend | 1 |
| CRIAR | `backend/functions/src/app.js` | Construir/exportar Express sem abrir porta | 2 |
| CRIAR | `backend/functions/src/errors/AppError.js` | Erro conhecido com status/code/details | 2 |
| CRIAR | `backend/functions/src/middlewares/notFound.js` | Resposta 404 consistente | 2 |
| CRIAR | `backend/functions/src/middlewares/authorize.js` | Autorização por role | 3 |
| CRIAR | `backend/functions/src/{repositories,services,controllers}/Specialty*.js` e `routes/specialties.js` | Camadas de especialidades | 4 |
| CRIAR | `backend/functions/src/{repositories,services,controllers}/Patient*.js` e `routes/patients.js` | Camadas de pacientes | 5 |
| CRIAR | `backend/functions/src/{repositories,services,controllers}/Doctor*.js` e `routes/doctors.js` | Camadas de médicos | 6 |
| CRIAR | `backend/functions/src/{repositories,services,controllers}/Appointment*.js` e `routes/appointments.js` | Camadas da agenda | 7 |
| CRIAR | `backend/functions/src/utils/` | Normalização, datas, CPF e helpers compartilhados | 4–7 |
| CRIAR | `firebase.json`, `firestore.rules`, `firestore.indexes.json` | Configuração reproduzível do Firestore/Emulators | 8 |
| CRIAR | `backend/functions/scripts/createUser.js`, `seed.js` | Provisionamento e dados fictícios | 3, 8 |
| CRIAR | `frontend/src/components/ProtectedRoute/index.jsx` e layout | Proteção e navegação | 9 |
| CRIAR | `frontend/src/services/{patient,doctor,specialty,appointment}Service.js` | Clientes dos endpoints | 10–11 |
| CRIAR | `frontend/src/pages/{Patients,Doctors,Specialties,Appointments}/index.jsx` | Telas do MVP | 10–11 |
| CRIAR | `frontend/src/components/{Patient,Doctor,Specialty,Appointment}/` | Formulários, listas e detalhes | 10–11 |
| CRIAR | `backend/functions/tests/` e `frontend/src/**/*.test.*` | Testes automatizados | 12 |

### 8.3 Arquivos a remover/renomear

- Nenhuma remoção obrigatória.
- `frontend/src/pages/Register` e `RegisterForm` podem permanecer fora das rotas ou ser removidos após confirmação; não devem permitir registro público.
- Os `.env.example` encontrados sob `.agents/` são artefatos de orientação e não substituem exemplos nas pastas reais. Eles não serão alterados.

## 9. Banco de dados e migrations

Firestore é schemaless e não usa migrations SQL, mas o projeto precisa de versionamento operacional:

- Coleções principais: `users`, `patients`, `specialties`, `doctors`, `appointments`.
- Coleções técnicas propostas: `uniqueKeys` para unicidade e `appointmentSlots` para conflitos.
- `createdAt`, `updatedAt`, `cancelledAt` como `Timestamp` do servidor.
- `startsAt` como `Timestamp`; `date` e `time` podem ser mantidos como campos derivados para formulários e leitura humana, com o service garantindo consistência.
- Índices compostos previstos: consultas por `doctorId + startsAt`, `patientId + startsAt`, `status + startsAt`, e combinações dos filtros realmente usados.
- Seed somente para dados fictícios e especialidades comuns.
- Mudanças futuras de formato exigirão script versionado e idempotente; não editar manualmente dados de produção.

## 10. APIs e contratos

Todas as rotas abaixo, exceto health check, exigem `Authorization: Bearer <Firebase ID token>`.

### 10.1 Respostas comuns

- Item: `{ "data": { ... } }`
- Lista: `{ "data": [ ... ], "count": 10 }`
- Erro: `{ "error": { "code": "CPF_ALREADY_EXISTS", "message": "...", "details": {} } }`
- Criação: `201`; leitura/atualização/cancelamento: `200`; exclusão: `204`.
- Entrada inválida: `400` ou `422` (escolher um padrão único na execução); não autenticado: `401`; sem permissão: `403`; não encontrado: `404`; conflito: `409`.

### 10.2 Infraestrutura e usuário

- `GET /` — health check.
- `GET /api/me` — perfil do usuário autenticado.
- `GET /api/users`, `GET /api/users/:id`, `POST /api/users`, `PATCH /api/users/:id`, `DELETE /api/users/:id` — administração interna, se incluída no MVP operacional; não expor senha.
- `PATCH /api/doctors/:id/user-link` ou contrato equivalente — vincular/desvincular médico e usuário de modo explícito.

### 10.3 Pacientes

- `POST /api/patients`
- `GET /api/patients?name=&cpf=&limit=`
- `GET /api/patients/:id`
- `PATCH /api/patients/:id`
- `DELETE /api/patients/:id`

Payload de criação: `name`, `cpf`, `birthDate` (`YYYY-MM-DD`), `email?`, `phone`, `address`.

### 10.4 Especialidades

- `POST /api/specialties`
- `GET /api/specialties?name=&limit=`
- `GET /api/specialties/:id`
- `PATCH /api/specialties/:id`
- `DELETE /api/specialties/:id`

Payload de criação: `name`.

### 10.5 Médicos

- `POST /api/doctors`
- `GET /api/doctors?name=&crm=&specialtyId=&limit=`
- `GET /api/doctors/:id`
- `PATCH /api/doctors/:id`
- `DELETE /api/doctors/:id`

Payload de criação: `crm`, `name`, `specialtyId`, `phone`, `email`, `userId?`.

### 10.6 Consultas

- `POST /api/appointments`
- `GET /api/appointments?from=&to=&status=&doctorId=&patientId=&limit=`
- `GET /api/appointments/:id`
- `PATCH /api/appointments/:id`
- `PATCH /api/appointments/:id/cancel`

Payload de criação: `patientId`, `doctorId`, `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `notes?`. Status e usuário agendador são definidos pelo servidor.

Payload de atualização: subconjunto permitido de `patientId`, `doctorId`, `date`, `time`, `notes`; `status` não é alterado por esse endpoint.

## 11. Validações e regras de negócio

- Aparar strings, rejeitar campos obrigatórios vazios e aplicar limites de tamanho.
- Nunca aceitar IDs de auditoria, timestamps, role ou status inicial diretamente do cliente quando forem responsabilidade do servidor.
- CPF válido, normalizado e único; não logar CPF completo em erros operacionais.
- CRM normalizado e único. A validação de formato por UF ficará dependente da definição do formato esperado.
- Email válido; armazenado normalizado em minúsculas quando aplicável.
- Especialidade obrigatória e existente antes de criar/alterar médico.
- Relações de consulta devem existir no momento da escrita.
- Não excluir entidades referenciadas; responder 409 com código útil ao frontend.
- Consulta não pode começar no passado nem duplicar slot de médico.
- Cancelamento preserva histórico e auditoria.
- Atualização parcial usa lista explícita de campos permitidos para impedir mass assignment.
- IDs inválidos/inexistentes não devem revelar stack ou detalhes do Firebase.
- Todas as consultas de lista terão limite máximo para evitar leitura irrestrita/custos inesperados.

## 12. Estratégia de testes

### 12.1 Unitários de backend — prioridade alta

- Services com repositories mockados.
- Normalizadores/validadores de CPF, CRM, email, data e horário.
- Regras de unicidade, referências, exclusão, status e autorização.
- Regras de slot: criação, conflito, remarcação e cancelamento.
- Mapeamento de erros conhecidos para status/codes.

### 12.2 Integração de backend — prioridade alta

- Supertest contra `app.js`, Firebase Auth/Firestore Emulator ou projeto isolado.
- Middleware com token ausente, inválido, expirado e usuário sem perfil.
- CRUDs completos e contratos JSON.
- Transações concorrentes para CPF, CRM, especialidade e slot.
- Filtros/ordenação e índices.
- Garantia de que exclusões bloqueadas não apagam dados.

### 12.3 Frontend — prioridade média

- AuthProvider: login, sessão, `/me`, logout e erros.
- ProtectedRoute e navegação.
- Formulários: campos, validações básicas, submissão e erros da API.
- Páginas: loading, vazio, erro, lista, detalhes, edição e confirmação.
- Consultas: conflito e cancelamento refletidos na interface.

### 12.4 End-to-end/smoke

1. Entrar como recepcionista.
2. Criar especialidade, médico e paciente.
3. Agendar consulta.
4. Confirmar detalhe e filtros.
5. Tentar conflito e receber aviso.
6. Remarcar e cancelar.
7. Confirmar bloqueio de exclusões relacionadas.
8. Sair e confirmar proteção das rotas.
9. Entrar como médico vinculado e validar acesso definido para o MVP.

## 13. Critérios de aceite

- [ ] Projeto Firebase, Auth Email/Senha e Firestore estão documentados e configuráveis sem commitar segredos.
- [ ] Backend inicia, oferece health check e trata 404/erros de modo padronizado.
- [ ] Usuário interno válido consegue fazer login/logout; usuário anônimo não acessa dados.
- [ ] Paciente não possui fluxo de login ou conta.
- [ ] Senha existe apenas no Firebase Authentication e nunca é persistida/retornada pela aplicação.
- [ ] Perfis suportam ao menos recepcionista e médico.
- [ ] Especialidades podem ser criadas, listadas, detalhadas, editadas e excluídas quando não referenciadas.
- [ ] Pacientes podem ser criados, listados, detalhados, editados e excluídos quando não referenciados.
- [ ] Médicos podem ser criados, listados, detalhados, editados e excluídos quando não referenciados/vinculados.
- [ ] CPF, CRM e nome normalizado de especialidade não podem duplicar, inclusive sob requisições concorrentes.
- [ ] Médico sempre referencia especialidade existente.
- [ ] Consulta sempre referencia médico e paciente existentes.
- [ ] Consulta é criada como agendada e registra o usuário agendador.
- [ ] Não é possível agendar duas consultas para o mesmo médico no mesmo slot.
- [ ] Consulta pode ser editada/remarcada sem corromper slots.
- [ ] Cancelamento é lógico, auditável e preserva a consulta.
- [ ] Entidade referenciada não é excluída silenciosamente.
- [ ] Listagens aceitam os filtros mínimos definidos e possuem limite.
- [ ] Telas de login, início, pacientes, médicos, especialidades e consultas funcionam no frontend.
- [ ] Cada tela de domínio permite listar, ver detalhes e executar as ações previstas.
- [ ] Frontend apresenta carregamento, vazio, erro e confirmação de ação destrutiva/cancelamento.
- [ ] Testes automatizados cobrem regras críticas e integração principal da API.
- [ ] Build do frontend e suíte do backend terminam sem erros.
- [ ] README permite que outro desenvolvedor configure e rode o MVP.

## 14. Riscos

- **Firestore não possui constraints:** unicidade e relações dependem de transações e documentos técnicos; implementação ingênua por query permite corridas.
- **Agenda e fuso horário:** representar data/hora incorretamente causa deslocamentos. Deve haver timezone explícito da clínica e casos de teste.
- **Duração não definida:** “mesmo horário” pode não ser suficiente se consultas durarem intervalos diferentes.
- **Autocadastro do template:** manter `/register` público contrariaria o uso interno e permitiria contas indevidas.
- **Permissões indefinidas:** sem matriz, médicos e recepcionistas terão o mesmo acesso autenticado no MVP; isso pode ser permissivo demais para dados sensíveis.
- **Dados sensíveis/LGPD:** CPF, contato e observações exigem acesso mínimo, logs seguros, backups e política de retenção antes de produção real.
- **Custos/queries:** listagens sem paginação e leituras para enriquecer relações podem causar N+1 e custo. Usar limites e buscar em lote/denormalizar somente quando medido.
- **Template incompleto:** a base não é uma funcionalidade pronta; os TODOs existentes precisam ser concluídos antes dos domínios.
- **Ausência atual de testes:** instalar/configurar ferramentas aumenta o escopo, mas é necessário para regras transacionais.
- **Credencial local:** arquivo service account é conveniente, porém arriscado; produção deve usar identidade gerenciada/secret manager.

## 15. Decisões arquiteturais

- **Firebase Auth guarda credenciais; Firestore guarda perfil.** Evita armazenar senha e duplicar responsabilidade de segurança.
- **Sem registro público.** O sistema é interno; provisionamento é administrativo.
- **Arquitetura em camadas já adotada pelo projeto.** Routes tratam roteamento, controllers HTTP, services regras, repositories Firestore.
- **Referências por ID e validação no service.** Compatível com Firestore e simples para o MVP.
- **Cancelamento em vez de exclusão de consulta.** Preserva histórico e atende ao verbo de negócio solicitado.
- **Unicidade e slots por transação.** Necessário para consistência concorrente.
- **Frontend não acessa Firestore diretamente.** Toda autorização/regra fica centralizada na API.
- **PATCH para atualizações parciais.** Evita exigir o documento completo e permite whitelist clara.
- **Frontend simples baseado em listas/formulários.** Prioriza fluxo e backend; calendário avançado não é necessário.
- **Preparar vínculo usuário-médico, mas mantê-lo opcional.** Atende ao requisito opcional sem bloquear cadastros administrativos.

## 16. Assunções

- A clínica opera inicialmente em `America/Sao_Paulo`.
- Apenas um estabelecimento/agenda é tratado; não há filiais.
- Todos os usuários internos autenticados podem executar os fluxos do MVP até existir matriz de permissões.
- Uma consulta possui um único médico e um único paciente.
- `endereço` é texto simples no MVP.
- Listagens de MVP têm volume moderado, mas ainda usarão limite.
- Data de nascimento usa `YYYY-MM-DD`; horário usa formato 24 horas `HH:mm`.
- A exclusão solicitada para pacientes/médicos/especialidades é física apenas quando não houver referências.
- Observações são administrativas e não constituem prontuário médico completo.

## 17. Questões em aberto

Estas questões não impedem a estrutura do plano, mas devem ser decididas antes ou durante os passos indicados:

1. **Permissões por cargo (Passo 3):** médico poderá alterar todos os pacientes/médicos/consultas ou apenas consultar sua própria agenda? Recomendação para MVP inicial: ambos os cargos acessam tudo, com `authorize` preparado para restrição.
2. **Criação de usuários (Passo 3):** somente Firebase Console/script administrativo ou tela exclusiva para administrador? Recomendação: script/console no MVP, sem tela adicional.
3. **Duração da consulta (Passo 7):** conflito é apenas mesmo horário ou há duração padrão (ex.: 30 minutos)? Recomendação: adicionar `durationMinutes = 30` e bloquear sobreposição se a clínica confirmar.
4. **CRM (Passo 6):** incluir UF separada (`crmUf`) e validar formato nacional? Recomendação: incluir UF, pois números podem repetir entre estados.
5. **CPF (Passo 5):** é obrigatório para todo paciente, inclusive estrangeiro/recém-nascido? O requisito atual foi tratado como obrigatório.
6. **Exclusão histórica:** pacientes e médicos com consultas canceladas também ficam bloqueados? Recomendação: bloquear se houver qualquer histórico e adotar inativação futuramente.
7. **LGPD/produção:** política de retenção, backups, auditoria e responsáveis precisam ser definidos antes de usar dados reais.

## 18. Ordem recomendada de execução

1. Passo 1 — Firebase e ambientes.
2. Passo 2 — infraestrutura HTTP e erros.
3. Passo 3 — autenticação, autorização e usuários.
4. Passo 4 — especialidades.
5. Passo 5 — pacientes (pode ocorrer em paralelo ao Passo 4 após a fundação, se houver equipe).
6. Passo 6 — médicos.
7. Passo 7 — consultas.
8. Passo 8 — índices, rules e seed (índices podem ser incrementados junto aos Passos 4–7).
9. Passo 9 — autenticação/layout frontend (pode começar após o Passo 3).
10. Passo 10 — telas dos cadastros.
11. Passo 11 — tela de consultas.
12. Passo 12 — consolidação dos testes, segurança e documentação; testes unitários devem ser escritos durante cada passo, não deixados integralmente para o final.

### Marcos verificáveis

- **Marco A — Fundação segura:** Passos 1–3.
- **Marco B — Cadastros via API:** Passos 4–6.
- **Marco C — Agenda via API:** Passos 7–8.
- **Marco D — MVP utilizável:** Passos 9–11.
- **Marco E — Entrega verificável:** Passo 12 e todos os critérios de aceite revisados.
