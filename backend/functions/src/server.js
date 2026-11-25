require('dotenv').config();
require('./config/firebase');

const express = require('express');
const cors = require('cors');
const { router } = require('./routes');
const { notFoundMiddleware } = require('./middlewares/notFound');
const { errorMiddleware } = require('./middlewares/error');

/**
 * ======================================================================================
 * Ponto de Entrada do Servidor (Server Entry Point)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Este é o arquivo que inicia toda a aplicação. Suas responsabilidades são:
 * 1. Criar a instância principal do aplicativo Express.
 * 2. Configurar "middlewares" globais, que são funções executadas em TODAS as
 * requisições (ex: 'cors' para permissões, 'express.json' para ler JSON).
 * 3. Registrar o roteador principal da aplicação.
 * 4. Definir a porta em que o servidor irá "ouvir" por requisições.
 * 5. Iniciar o servidor.
 */

// 🎯 Objetivo 1: Criar e configurar o aplicativo Express.
const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN }));
app.use(express.json({ limit: '1mb' }));


// 🎯 Objetivo 2: Rota de "Health Check".
// É uma boa prática ter uma rota simples na raiz que apenas confirma que o
// servidor está no ar e respondendo.
app.get('/', (req, res) => {
  res.json({ message: 'API rodando com sucesso!' });
});


// 🎯 Objetivo 3: Registrar as rotas da aplicação.
app.use('/api', router);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

// 🎯 Objetivo 4: Configurar a porta e iniciar o servidor.
// O servidor precisa saber em qual porta "escutar". É uma boa prática permitir que
// a porta seja configurada por uma variável de ambiente (process.env.PORT), com um
// valor padrão (como 3000) caso ela não seja definida.
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
});