import api from './api';

export const specialtyService = {
  async list({ name = '', limit = 20 } = {}) {
    const params = { limit };
    if (name.trim()) params.name = name.trim();

    const response = await api.get('/specialties', { params });
    return response.data; // { data: [...], count: N }
  },

  async getById(id) {
    const response = await api.get(`/specialties/${id}`);
    return response.data; // { data: {...} }
  },

  async create(payload) {
    const response = await api.post('/specialties', payload);
    return response.data; // { data: {...} }
  },

  /*
   * PRÓXIMA ENTREGA (UPDATE E DELETE):
   *
  async update(id, payload) {
    const response = await api.patch(`/specialties/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    await api.delete(`/specialties/${id}`);
  },
  */
};
