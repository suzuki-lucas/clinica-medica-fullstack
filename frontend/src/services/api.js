import axios from 'axios';
import { signOut } from 'firebase/auth';
import { auth } from './firebase';

/**
 * ======================================================================================
 * Configuração da API HTTP (HTTP API Configuration)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Este arquivo configura o cliente HTTP para comunicação com o backend.
 * Inclui configurações automáticas de autenticação e tratamento de erros.
 *
 * Funcionalidades:
 * ---------------
 * 1. Configuração base da URL do backend
 * 2. Interceptor de requisição: adiciona token de autenticação automaticamente
 * 3. Interceptor de resposta: trata erros de autenticação automaticamente
 *
 * Interceptors:
 * ------------
 * São funções que executam automaticamente antes de enviar requisições
 * ou após receber respostas, permitindo modificar ou tratar os dados.
 */

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(
  async (config) => {
    const user = auth.currentUser;
    if (user) {
      // sem o "true": o Firebase só renova o token quando ele está perto de vencer
      const token = await user.getIdToken();
      config.headers.authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// se a API disser que o token não vale (401), desloga
// (o 403 não desloga, porque pode ser só falta de permissão naquele recurso)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      await signOut(auth);
    }
    return Promise.reject(error);
  }
);

export default api;