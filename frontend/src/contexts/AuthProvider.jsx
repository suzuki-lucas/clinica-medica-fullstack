import { useState, useCallback, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth } from '../services/firebase';
import api from '../services/api';
import { AuthContext } from './AuthContext';

/**
 * ======================================================================================
 * Provedor de Autenticação (Authentication Provider)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Este componente fornece as funcionalidades de autenticação para toda a aplicação.
 * É um "wrapper" que envolve outros componentes e fornece acesso aos dados/funções de auth.
 *
 * Responsabilidades:
 * ------------------
 * 1. Gerenciar o estado do usuário logado
 * 2. Controlar o estado de carregamento
 * 3. Implementar funções de login, registro e logout
 * 4. Escutar mudanças no estado de autenticação do Firebase
 * 5. Sincronizar dados do usuário com o backend
 *
 * Estados Importantes:
 * -------------------
 * - user: Dados do usuário logado (null se não estiver logado)
 * - loading: true enquanto verifica se há usuário logado
 */

// traduz os erros pra mensagens que o usuário entende
function friendlyError(err) {
  if (err.response?.status === 403) {
    return 'Sua conta não tem perfil no sistema. Fale com o administrador.';
  }
  if (err.response) {
    return 'Não foi possível carregar seu perfil. Tente de novo.';
  }
  const invalid = [
    'auth/invalid-credential',
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-email',
  ];
  if (invalid.includes(err.code)) return 'E-mail ou senha incorretos.';
  if (err.code === 'auth/too-many-requests') {
    return 'Muitas tentativas. Espere um pouco e tente de novo.';
  }
  return 'Não foi possível entrar. Confira sua conexão e tente de novo.';
}

// busca o perfil (nome, role) na API
async function loadProfile() {
  const response = await api.get('/me');
  return response.data.data ?? response.data;
}

export function AuthProvider({ children }) {
  // 🎯 Objetivo 1: Configurar os estados
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // 🎯 Objetivo 2: Escutar mudanças na autenticação
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await loadProfile();
        setUser({ uid: currentUser.uid, email: currentUser.email, ...profile });
      } catch (err) {
        // logou no Firebase mas não tem perfil válido: não deixa entrar
        await firebaseSignOut(auth);
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);


  // 🎯 Objetivo 3: Implementar função de login
  const signIn = useCallback(async ({ email, password }) => {
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const profile = await loadProfile();
      setUser({ uid: credential.user.uid, email: credential.user.email, ...profile });
    } catch (err) {
      await firebaseSignOut(auth);
      throw new Error(friendlyError(err));
    }
  }, []);

  // 🎯 Objetivo 4: Implementar função de registro
  // TODO: Crie uma função signUp usando useCallback.
  // Parâmetros: { name, email, password }
  // Use createUserWithEmailAndPassword(auth, email, password)
  // Após criar no Firebase, envie os dados para o backend via api.post('/users')
  // Atualize o estado user com os dados do Firebase

  // 🎯 Objetivo 5: Implementar função de logout
  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
  }, []);

  // 🎯 Objetivo 6: Retornar o Provider
  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}