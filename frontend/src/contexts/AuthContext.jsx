import { createContext } from 'react';

/**
 * ======================================================================================
 * Contexto de Autenticação (Authentication Context)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * O Context é uma forma de compartilhar dados entre componentes sem precisar
 * passar props manualmente por toda a árvore de componentes.
 * 
 * Este contexto específico irá compartilhar:
 * - Informações do usuário logado
 * - Estado de carregamento da autenticação
 * - Funções para login, logout e registro
 *
 * Como funciona:
 * --------------
 * 1. Criamos o contexto com createContext()
 * 2. Fornecemos valores através de um Provider
 * 3. Consumimos os valores em qualquer componente filho
 */

export const AuthContext = createContext({});