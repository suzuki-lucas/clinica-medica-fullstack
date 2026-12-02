// Remove tudo que não for número (usado antes de enviar CPF/telefone para a API)
export function onlyDigits(value = '') {
  return String(value).replace(/\D/g, '');
}

// Formata 11 dígitos como 000.000.000-00 para exibição na tabela e nos detalhes
export function formatCpf(value = '') {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length !== 11) return value || '-';
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

// Formata telefone brasileiro (10 ou 11 dígitos) para exibição
export function formatPhone(value = '') {
  const digits = onlyDigits(value);
  if (digits.length === 11) {
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  }
  if (digits.length === 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  }
  return value || '-';
}

// Converte YYYY-MM-DD para DD/MM/YYYY sem deslocamento de fuso horário
export function formatDateBR(value = '') {
  if (!value) return '-';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

// Formata timestamps ISO (createdAt / updatedAt) para data/hora legível
export function formatDateTimeBR(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('pt-BR');
}
