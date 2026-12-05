const onlyDigits = (v) => String(v ?? '').replace(/\D/g, '');

export function formatCpf(value) {
  const d = onlyDigits(value);
  if (d.length !== 11) return value || '-';
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatPhone(value) {
  const d = onlyDigits(value);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return value || '-';
}

// "1990-05-10" -> "10/05/1990"
export function formatDateBr(value) {
  if (!value) return '-';
  const [y, m, d] = String(value).split('-');
  return `${d}/${m}/${y}`;
}

// ISO -> "04/12/2026 21:02"
export function formatTimestampBr(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function todayInClinic() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

export { onlyDigits };