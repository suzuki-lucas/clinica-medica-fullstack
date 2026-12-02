import api from './api';

export const doctorService = {
  async list({ name = '', crm = '', specialtyId = '', limit = 20 } = {}) {
    const params = { limit };
    // Atenção: o backend rejeita name e crm simultâneos (400 INVALID_FILTER_COMBINATION)
    if (name.trim()) params.name = name.trim();
    if (crm.trim()) params.crm = crm.trim();
    if (specialtyId.trim()) params.specialtyId = specialtyId.trim();

    const response = await api.get('/doctors', { params });
    return response.data; // { data: [...], count: N }
  },

  async getById(id) {
    const response = await api.get(`/doctors/${id}`);
    return response.data; // { data: {...} }
  },

  async create(payload) {
    const response = await api.post('/doctors', payload);
    return response.data; // { data: {...} }
  },

  /*
   * PRÓXIMA ENTREGA (UPDATE, VÍNCULO DE USUÁRIO E DELETE):
   *
  async update(id, payload) {
    const response = await api.patch(`/doctors/${id}`, payload);
    return response.data;
  },

  async updateUserLink(id, userId) {
    const response = await api.patch(`/doctors/${id}/user-link`, { userId });
    return response.data;
  },

  async remove(id) {
    await api.delete(`/doctors/${id}`);
  },
  */
};
