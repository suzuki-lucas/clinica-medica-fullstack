const AppError = require('../errors/AppError');

function notFoundMiddleware(req, res, next) {
    next(new AppError(404, 'NOT_FOUND', 'Rota não encontrada'));
}

module.exports = { notFoundMiddleware }