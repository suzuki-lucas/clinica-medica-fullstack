import { Link } from 'react-router-dom';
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

// ready: false = tela ainda não existe (vira link quando o passo dela for entregue)
const SHORTCUTS = [
  { label: 'Pacientes', to: '/patients', ready: false },
  { label: 'Médicos', to: '/doctors', ready: false },
  { label: 'Especialidades', to: '/specialties', ready: false },
  { label: 'Consultas', to: '/appointments', ready: true },
];

// TODO: Crie e exporte como padrão a função Dashboard.
export default function Dashboard() {
  const { user } = useAuth();

  const cardStyle = {
    display: 'block',
    padding: '18px 16px',
    border: '1px solid #bcd6e6',
    borderRadius: 10,
    background: '#f0f9ff',
    color: '#005a8d',
    fontWeight: 600,
    textDecoration: 'none',
  };

  return (
    <div>
      <h2 style={{ margin: 0, fontSize: 20, color: '#005a8d', fontWeight: 700 }}>
        Olá, {user.name}!
      </h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          marginTop: 20,
          maxWidth: 800,
        }}
      >
        {SHORTCUTS.map((item) =>
          item.ready ? (
            <Link key={item.to} to={item.to} style={cardStyle}>
              {item.label}
            </Link>
          ) : (
            <span key={item.to} style={{ ...cardStyle, opacity: 0.55 }} title="Em breve">
              {item.label}
            </span>
          )
        )}
      </div>
    </div>
  );
}