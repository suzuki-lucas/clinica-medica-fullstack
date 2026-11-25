const { AppError } = require('../errors/AppError');

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError(401, 'UNAUTHENTICATED', 'Não autenticado'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new AppError(403, 'FORBIDDEN', 'Você não tem permissão para esta ação'));
  }
  return next();
};

module.exports = { authorize };