const FRIENDLY_MESSAGES_BY_CODE = {
  VALIDATION_ERROR: 'Verifique os campos preenchidos e tente novamente.',
  INVALID_LIMIT: 'Limite de registros inválido.',
  INVALID_FILTER_COMBINATION: 'Não é possível filtrar por nome e CRM ao mesmo tempo.',
  SPECIALTY_NAME_ALREADY_EXISTS: 'Já existe uma especialidade cadastrada com este nome.',
  SPECIALTY_NOT_FOUND: 'Especialidade não encontrada.',
  PATIENT_CPF_ALREADY_EXISTS: 'Já existe um paciente cadastrado com este CPF.',
  PATIENT_NOT_FOUND: 'Paciente não encontrado.',
  DOCTOR_CRM_ALREADY_EXISTS: 'Já existe um médico cadastrado com este CRM.',
  DOCTOR_NOT_FOUND: 'Médico não encontrado.',
  USER_NOT_FOUND: 'Usuário não encontrado.',
  USER_ROLE_NOT_DOCTOR: 'O usuário selecionado não possui perfil de médico.',
  USER_ALREADY_LINKED: 'Este usuário já está vinculado a outro médico.',
  // PRÓXIMA ENTREGA (DELETE):
  // SPECIALTY_IN_USE: 'Não é possível excluir: existem médicos vinculados a esta especialidade.',
  // PATIENT_HAS_APPOINTMENTS: 'Não é possível excluir: existem consultas vinculadas a este paciente.',
  // DOCTOR_HAS_APPOINTMENTS: 'Não é possível excluir: existem consultas vinculadas a este médico.',
  // DOCTOR_HAS_USER: 'Não é possível excluir: desvincule o usuário antes de excluir o médico.',
};

export function getApiErrorMessage(err, fallback = 'Ocorreu um erro inesperado. Tente novamente.') {
  // Caso o backend esteja desligado ou haja falha de rede
  if (!err?.response) {
    return 'Não foi possível conectar ao servidor. Verifique se o backend está rodando.';
  }

  const { status, data } = err.response;
  const apiError = data?.error;

  if (apiError?.code && FRIENDLY_MESSAGES_BY_CODE[apiError.code]) {
    return apiError.message || FRIENDLY_MESSAGES_BY_CODE[apiError.code];
  }

  if (apiError?.message) {
    return apiError.message;
  }

  if (status === 400) return 'Dados inválidos. Revise o formulário.';
  if (status === 404) return 'Registro não encontrado.';
  if (status === 409) return 'Conflito de dados: este registro já existe ou está em uso.';

  return fallback;
}
