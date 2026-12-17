# Medical Clinic Management — Sistema de Gestão de Clínica Médica

Sistema web full-stack desenvolvido em equipe na **Beets Jr** para gestão interna de uma clínica médica (uso exclusivo por recepcionistas e médicos; pacientes não possuem acesso ao sistema). A aplicação cobre o gerenciamento completo de **Pacientes, Médicos, Especialidades e Consultas**, com controle de acesso por perfil, máquina de estados para agendamentos e transações atômicas no Firestore para integridade de dados.

---

## Principais Funcionalidades

* **Autenticação e Controle de Acesso (RBAC):** login com Firebase Authentication via token Bearer, carregamento de perfil interno no Firestore (`receptionist` e `doctor`), bloqueio de rotas sem cadastro público e senhas nunca persistidas no banco ou retornadas pela API.
* **Dashboard:** painel inicial autenticado com atalhos rápidos para os domínios clínicos e visualização de gráficos com Recharts.
* **Gestão de Especialidades:** CRUD completo com normalização de acentos/caixa, unicidade transacional e bloqueio de exclusão caso existam médicos vinculados (`409 Conflict`).
* **Gestão de Pacientes:** CRUD completo com normalização e unicidade de CPF, máscaras visuais no frontend e bloqueio de exclusão com consultas vinculadas.
* **Gestão de Médicos:** CRUD completo com normalização e unicidade de CRM, vínculo obrigatório com especialidade, vínculo bidirecional opcional com conta de usuário (`role: doctor`) e busca por nome, CRM ou especialidade.
* **Agenda e Consultas:** agendamento, listagem filtrável, visualização detalhada, edição/remarcação atômica e fluxo de status com histórico (`statusHistory`).
  * **Tipos e horários:** suporte a Consulta (30 min) e Retorno (10 min), com validação de horário comercial (segunda a sexta, 07:00 às 18:00, fuso `America/Sao_Paulo`).
  * **Máquina de estados:** `scheduled` → `confirmed` → `checked_in` → `in_progress` → `completed`, além de cancelamento lógico (`cancelled`) e falta (`no_show`) com liberação automática do horário.

---

## Arquitetura e Decisões Técnicas

O backend segue uma **arquitetura em camadas** estrita em Node.js + Express, separando HTTP, regras de negócio e persistência para facilitar manutenção e testes unitários:

```mermaid
flowchart LR
    U["Usuário interno"] --> FE["React + Vite / Axios"]
    FE --> FA["Firebase Auth"]
    FA -->|ID Token| FE
    FE -->|Bearer Token| RT["Express Routes"]
    RT --> AM["Auth & Authorize Middlewares"]
    AM --> CT["Controllers"]
    CT --> SV["Services / Regras de Negócio"]
    SV --> RP["Repositories"]
    RP --> FS[("Cloud Firestore")]
    SV --> EH["AppError / Error Middleware"]
    EH --> FE
```

### Destaques de Engenharia

* **Consistência transacional no Firestore (`uniqueKeys`):** como o Firestore não possui *constraints* de unicidade ou chaves estrangeiras nativas, a unicidade de especialidades, CPFs e CRMs é garantida por transações atômicas (`db.runTransaction`) com documentos auxiliares em `uniqueKeys` (evitando condições de corrida sob requisições simultâneas).
* **Prevenção de consultas N+1 (`db.getAll`):** na listagem de médicos, as especialidades distintas são buscadas em uma única chamada em lote (`SpecialtyRepository.findByIds`), evitando múltiplas leituras sequenciais no banco.
* **Controle de concorrência em agenda:** o agendamento e a remarcação de consultas usam chaves determinísticas de slot (`doctorId + startsAt`) em transações atômicas, impedindo choque de horários para o mesmo médico e liberando o slot em cancelamentos ou faltas.
* **Padronização de API e Erros:** respostas HTTP consistentes com envelopes (`{ data }` e `{ data, count }`) e tratamento centralizado via `AppError` (`statusCode`, `code`, `message`, `details`) + `asyncHandler`, sem expor detalhes internos em produção.

---

## Minhas Contribuições no Projeto

Por se tratar de um projeto colaborativo, abaixo estão as entregas que desenvolvi diretamente:

* **Backend de Especialidades (CRUD completo):** implementação das quatro camadas (`SpecialtyRepository`, `SpecialtyService`, `SpecialtyController`, `routes/specialties.js`), utilitários compartilhados (`asyncHandler.js` e `specialtyName.js`), trava transacional em `uniqueKeys`, exclusão segura (`409 SPECIALTY_IN_USE`) e suíte de testes unitários, de integração e de concorrência.
* **Backend de Médicos (CRUD completo + vínculo de usuário):** implementação das camadas de Médicos e `utils/doctor.js`, normalização e unicidade de CRM sob concorrência, endpoint dedicado para vínculo bidirecional com usuário (`PATCH /api/doctors/:id/user-link`), leitura em lote (`findByIds` com `db.getAll`) para enriquecimento sem N+1, mapeamento de índice composto no Firestore e testes automatizados.
* **Edição de Consultas (Full-stack):** implementação do endpoint `PATCH /api/appointments/:id` respeitando os status editáveis (`scheduled`, `confirmed`) e a troca atômica de slots no backend, integrada ao fluxo de edição no frontend (`AppointmentForm`, `AppointmentDetails`, `Appointments` e `appointmentService`).
* **Frontend de Cadastros e Dashboard:** criação dos serviços de API, telas e componentes compartilhados para Especialidades, Pacientes e Médicos (`/specialties`, `/patients`, `/doctors`), formatação de campos, tratamento amigável de erros HTTP (400/404/409), ativação dos fluxos de edição/exclusão e ajustes no Dashboard.

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend** | React, Vite, JavaScript (ES Modules), React Router, Axios, Recharts |
| **Backend** | Node.js, Express, JavaScript (CommonJS), Firebase Admin SDK |
| **Banco e Auth** | Cloud Firestore, Firebase Authentication |
| **Testes** | `node:test` nativo (unitários, integração e concorrência) |

---

## Estrutura do Projeto

```text
.
├── backend/
│   └── functions/
│       ├── scripts/             # Provisionamento de usuários internos (createUser.js)
│       ├── src/
│       │   ├── config/          # Inicialização do Firebase Admin
│       │   ├── controllers/     # Camada HTTP enxuta
│       │   ├── errors/          # AppError padronizado
│       │   ├── middlewares/     # auth, authorize, notFound e tratamento de erros
│       │   ├── repositories/    # Acesso ao Firestore e transações
│       │   ├── routes/          # Rotas REST sob /api
│       │   ├── services/        # Regras de negócio e validações
│       │   └── utils/           # Normalizadores, datas e asyncHandler
│       └── tests/
│           ├── unit/            # Testes unitários de services
│           └── integration/     # Testes de integração e concorrência
└── frontend/
    └── src/
        ├── components/          # Layout, formulários, detalhes e componentes compartilhados
        ├── contexts/            # AuthContext e AuthProvider
        ├── hooks/               # useAuth
        ├── pages/               # Login, Dashboard, Specialties, Patients, Doctors, Appointments
        ├── routes/              # Rotas públicas e protegidas
        ├── services/            # Cliente Axios e serviços por domínio
        └── utils/               # Máscaras, formatadores e mapeamento de erros da API
```

---

## Capturas de Tela

### Dashboard
![Dashboard](docs/images/dashboard.png)

### Telas do Sistema
| Agenda e Consultas | Gestão de Médicos |
| :---: | :---: |
| ![Consultas](docs/images/appointments.png) | ![Médicos](docs/images/doctors.png) |

| Gestão de Pacientes | Gestão de Especialidades |
| :---: | :---: |
| ![Pacientes](docs/images/patients.png) | ![Especialidades](docs/images/specialties.png) |

---

## Como Rodar Localmente

### Pré-requisitos
* Node.js (versão 18+)
* Conta/projeto no Firebase com **Authentication** (E-mail/Senha) e **Cloud Firestore** ativos

### 1. Clonar o repositório
```bash
git clone https://github.com/SEU-USUARIO/medical-clinic-management.git
cd medical-clinic-management
```

### 2. Configurar e iniciar o Backend
```bash
cd backend/functions
npm install
cp .env.example .env
```
Preencha o arquivo `.env` com suas credenciais do Firebase Admin e o fuso da clínica (`CLINIC_TIMEZONE=America/Sao_Paulo`). Em seguida, inicie o servidor (porta padrão `3001`):
```bash
npm start
```

Para provisionar um usuário interno inicial no Firestore após criá-lo no Firebase Auth:
```bash
node scripts/createUser.js usuario@clinica.com "Nome do Usuário" receptionist
```

### 3. Configurar e iniciar o Frontend
Em outro terminal, a partir da raiz do projeto:
```bash
cd frontend
npm install
cp .env.example .env
```
Preencha as variáveis `VITE_*` com a configuração Web do Firebase e a URL da API. Depois, execute:
```bash
npm run dev
```

### 4. Executar os Testes (Backend)
Dentro de `backend/functions`:
```bash
# Testes unitários (sem dependência do servidor)
node --test tests/unit/services/SpecialtyService.test.js
node --test tests/unit/services/DoctorService.test.js

# Testes de integração e concorrência (com o servidor rodando e um ID Token válido)
TEST_AUTH_TOKEN="SEU_ID_TOKEN" node --test tests/integration/specialties.test.js
TEST_AUTH_TOKEN="SEU_ID_TOKEN" node --test tests/integration/doctors.test.js
```

---

## Equipe e Créditos

Projeto desenvolvido em equipe na **Beets Jr**.
