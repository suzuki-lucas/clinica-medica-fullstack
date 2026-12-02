import api from './api';

export const patientService = {
  async list({ name = '', cpf = '', limit = 20 } = {}) {
    const params = { limit };
    if (name.trim()) params.name = name.trim();
    if (cpf.trim()) params.cpf = cpf.trim();

    const response = await api.get('/patients', { params });
    return response.data; // { data: [...], count: N }
  },

  async getById(id) {
    const response = await api.get(`/patients/${id}`);
    return response.data; // { data: {...} }
  },

  async create(payload) {
    const response = await api.post('/patients', payload);
    return response.data; // { data: {...} }
  },

  /*
   * PRÓXIMA ENTREGA (UPDATE E DELETE):
   *
  async update(id, payload) {
    const response = await api.patch(`/patients/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    await api.delete(`/patients/${id}`);
  },
  */
};
