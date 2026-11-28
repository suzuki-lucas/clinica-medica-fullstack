import { useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';

/**
 * ======================================================================================
 * Hook Personalizado de Autenticação (Custom Authentication Hook)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Este é um hook personalizado que facilita o acesso aos dados de autenticação.
 * Em vez de usar useContext(AuthContext) diretamente em cada componente,
 * usamos este hook que também inclui validação de uso correto.
 *
 * Vantagens:
 * ----------
 * 1. Simplifica o uso: useAuth() em vez de useContext(AuthContext)
 * 2. Inclui validação automática de uso correto
 * 3. Melhor experiência de desenvolvimento com mensagens de erro claras
 * 4. Centraliza a lógica de acesso ao contexto
 */

// TODO: Crie e exporte a função useAuth.
export function useAuth() {
  const context = useContext(AuthContext);

  // o contexto começa como {}, então só checar !context nunca falharia
  if (!context || !context.signIn) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }

  return context;
}