export const CLINIC_TIMEZONE = import.meta.env.VITE_CLINIC_TIMEZONE || 'America/Sao_Paulo';
export const NOTES_MAX_LENGTH = 500;

export const STATUS_LABELS = {
  scheduled: 'Agendada',
  confirmed: 'Confirmada',
  checked_in: 'Check-in feito',
  in_progress: 'Em atendimento',
  completed: 'Finalizada',
  cancelled: 'Cancelada',
  no_show: 'Faltou',
};

export const STATUS_ACTIONS = {
  scheduled: [
    { to: 'confirmed', label: 'Confirmar' },
    { to: 'no_show', label: 'Marcar falta', danger: true },
    { to: 'cancelled', label: 'Cancelar consulta', danger: true },
  ],
  confirmed: [
    { to: 'checked_in', label: 'Fazer check-in' },
    { to: 'no_show', label: 'Marcar falta', danger: true },
    { to: 'cancelled', label: 'Cancelar consulta', danger: true },
  ],
  checked_in: [
    { to: 'in_progress', label: 'Iniciar atendimento' },
    { to: 'cancelled', label: 'Cancelar consulta', danger: true },
  ],
  in_progress: [{ to: 'completed', label: 'Finalizar' }],
  completed: [],
  cancelled: [],
  no_show: [],
};

export const DOCTOR_ALLOWED = ['in_progress', 'completed'];

export const INACTIVE_STATUSES = ['cancelled', 'no_show'];

// data e hora de agora no fuso da clínica: { date: 'YYYY-MM-DD', time: 'HH:mm' }
export function nowInClinic() {
  const [date, time] = new Date().toLocaleString('sv-SE', { timeZone: CLINIC_TIMEZONE }).split(' ');
  return { date, time: time.slice(0, 5) };
}

// '2026-12-10' -> '10/12/2026'
export function formatDate(date) {
  if (!date) return '-';
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

// timestamp ISO (UTC) -> '10/12/2026 14:30' no fuso da clínica
export function formatTimestamp(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: CLINIC_TIMEZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function toPatientOption(patient) {
  return {
    value: patient.id,
    label: patient.birthDate
      ? `${patient.name} — nasc. ${formatDate(patient.birthDate)}`
      : patient.name,
  };
}

export function toDoctorOption(doctor) {
  const specialty = doctor.specialty?.name ? ` (${doctor.specialty.name})` : '';
  return { value: doctor.id, label: `${doctor.name} — CRM ${doctor.crm}${specialty}` };
}

const MESSAGES = {
  APPOINTMENT_SLOT_TAKEN:
    'Este médico já tem uma consulta nesse horário. Escolha outro horário ou outro médico.',
  APPOINTMENT_IN_THE_PAST: 'Não é possível agendar no passado. Escolha uma data e hora futuras.',
  PATIENT_NOT_FOUND: 'O paciente selecionado não existe mais. Escolha outro paciente.',
  DOCTOR_NOT_FOUND: 'O médico selecionado não existe mais. Escolha outro médico.',
  APPOINTMENT_NOT_FOUND: 'Consulta não encontrada. Ela pode ter sido removida.',
  INVALID_PERIOD: 'A data inicial não pode ser posterior à data final.',
  INVALID_STATUS_TRANSITION: 'Essa mudança de status não é permitida para esta consulta.',
  NO_SHOW_BEFORE_START: 'Só é possível marcar falta depois do horário da consulta.',
  FORBIDDEN: 'Você não tem permissão para alterar esta consulta.',
};

// transforma o erro do Axios em { status, code, field, message } com texto amigável
export function describeError(err, fallback = 'Algo deu errado. Tente novamente.') {
  const response = err?.response;

  if (!response) {
    return {
      status: null,
      code: 'NETWORK_ERROR',
      field: undefined,
      message: 'Sem conexão com o servidor. Verifique a internet e tente de novo.',
    };
  }

  const apiError = response.data?.error;
  const code = apiError?.code;
  let message = MESSAGES[code];

  if (!message) {
    if (response.status === 403) message = 'Você não tem permissão para esta ação.';
    else if (response.status >= 500) message = 'Erro no servidor. Tente novamente em instantes.';
    else message = apiError?.message || fallback;
  }

  return { status: response.status, code, field: apiError?.details?.field, message };
}