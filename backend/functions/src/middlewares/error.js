// TODO: Implementar middleware de tratamento de erros
// Dica: Recebe 3 parâmetros: error, req, res
// Dica: Sempre deve retornar uma resposta JSON com erro
// 
function errorMiddleware(error, req, res, next) {
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {code: 'INVALID_JSON', message: 'JSON inválido' },
    });
  }
  
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
  }

  console.error('Erro inesperado:', error);
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor' },
  });
}

module.exports = { errorMiddleware };
