//import { Link } from 'react-router-dom'; -- TODO: adicionado depois que as telas forem implementadas
import { useAuth } from '../../hooks/useAuth';

/**
 * ======================================================================================
 * Página do Dashboard (Dashboard Page)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Esta é a página principal da aplicação, exibida após o login bem-sucedido.
 * É aqui que você implementará a funcionalidade principal do tema do seu projeto.
 *
 * Funcionalidades Base:
 * --------------------
 * 1. Exibir mensagem de boas-vindas personalizada
 * 2. Fornecer navegação para funcionalidades principais
 * 3. Botão de logout
 * 4. Interface para a funcionalidade principal do seu tema
 * 
 * Nota: Este é apenas o ponto de partida - desenvolva conforme seu tema!
 */

const SHORTCUTS = [
  { label: 'Pacientes', to: '/patients' },
  { label: 'Médicos', to: '/doctors' },
  { label: 'Especialidades', to: '/specialties' },
  { label: 'Consultas', to: '/appointments' },
];

// TODO: Crie e exporte como padrão a função Dashboard.
export default function Dashboard() {
  const { user } = useAuth();

  return (
    <h2 style={{ margin: 0, fontSize: 20, color: '#005a8d', fontWeight: 700 }}>
      Olá, {user.name}!
    </h2>
  );
}