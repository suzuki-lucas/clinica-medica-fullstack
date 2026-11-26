const { AppError } = require('../errors/AppError');

function normalizeText(value) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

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

  return {
    name,
    normalizedName: normalizeText(name),
  };
}

module.exports = { normalizeSpecialtyName, normalizeText };
