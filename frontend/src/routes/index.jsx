import { Routes, Route, Navigate } from 'react-router-dom';
import Login from '../pages/Login';
import Dashboard from '../pages/Dashboard';
import Appointments from '../pages/Appointments';
import Layout from '../components/Layout';
import { useAuth } from '../hooks/useAuth';
import SpecialtiesPage from '../pages/Specialties';
import PatientsPage from '../pages/Patients';
import DoctorsPage from '../pages/Doctors';

/**
 * ======================================================================================
 * Sistema de Rotas da Aplicação (Application Routing System)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Este arquivo define todas as rotas (URLs) da aplicação e controla a navegação.
 * Inclui proteção de rotas baseada no estado de autenticação do usuário.
 *
 * Tipos de Rotas:
 * ---------------
 * 1. Rotas Públicas: Acessíveis sem login (ex: /login, /register)
 * 2. Rotas Privadas: Requerem autenticação (ex: /dashboard, /users)
 * 3. Redirecionamentos: Baseados no status de autenticação
 *
 * Componente PrivateRoute:
 * ------------------------
 * É um wrapper que verifica se o usuário está logado antes de renderizar
 * o componente. Se não estiver logado, redireciona para /login.
 */

// 🎯 Objetivo 1: Criar componente de rota privada
// sem login vai pro /login; com login mostra a página dentro do Layout (menu + sair)
function PrivateRoute({ children, roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Layout>{children}</Layout>;
}

// 🎯 Objetivo 2: Criar o componente principal de rotas
// TODO: Crie e exporte como padrão a função AppRoutes.
export default function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <Dashboard />
          </PrivateRoute>
        }
      />
      <Route
        path="/appointments"
        element={
          <PrivateRoute>
            <Appointments />
          </PrivateRoute>
        }
      />
      
      <Route
        path="/specialties"
        element={
          <PrivateRoute roles={['receptionist']}>
            <SpecialtiesPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/patients"
        element={
          <PrivateRoute roles={['receptionist']}>
            <PatientsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/doctors"
        element={
          <PrivateRoute roles={['receptionist']}>
            <DoctorsPage />
          </PrivateRoute>
        }
      />

      {/* as rotas de pacientes, médicos etc. entram nos próximos passos */}
      <Route path="/" element={<Navigate to={user ? '/dashboard' : '/login'} />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}