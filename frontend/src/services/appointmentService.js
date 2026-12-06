import api from './api';

// remove filtros vazios para não mandar "?status=&doctorId=" na URL
function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  );
}

export async function listAppointments(filters = {}) {
  const { data } = await api.get('/appointments', { params: cleanParams(filters) });
  return { items: data.data, count: data.count };
}

export async function getAppointment(id) {
  const { data } = await api.get(`/appointments/${encodeURIComponent(id)}`);
  return data.data;
}

export async function createAppointment(payload) {
  const { data } = await api.post('/appointments', payload);
  return data.data;
}

export async function updateAppointment(id, payload) {
  const { data } = await api.patch(`/appointments/${encodeURIComponent(id)}`, payload);
  return data.data;
}

export async function changeAppointmentStatus(id, status) {
  const { data } = await api.patch(`/appointments/${encodeURIComponent(id)}/status`, { status });
  return data.data;
}

// Listas usadas nos seletores do formulário e dos filtros.
// A API limita a 100 itens, então a busca por nome (prefixo) ajuda quando há muitos cadastros.
export async function listPatients(name) {
  const { data } = await api.get('/patients', { params: cleanParams({ name, limit: 100 }) });
  return data.data;
}

export async function listDoctors(name) {
  const { data } = await api.get('/doctors', { params: cleanParams({ name, limit: 100 }) });
  return data.data;
}
