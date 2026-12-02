import { Link } from 'react-router-dom'; // TODO: adicionado depois que as telas forem implementadas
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
  { label: 'Pacientes', to: '/patients', ready: true },
  { label: 'Médicos', to: '/doctors', ready: true },
  { label: 'Especialidades', to: '/specialties', ready: true },
  { label: 'Consultas', to: '/appointments', ready: false },
];

// TODO: Crie e exporte como padrão a função Dashboard.
export default function Dashboard() {
  const { user } = useAuth();

  return (
    <div>
      <h2 style={{ margin: 0, fontSize: 20, color: '#005a8d', fontWeight: 700 }}>
        Olá, {user.name}!
      </h2>

      <p style={{ marginTop: 8, color: '#4b5563', fontSize: 14 }}>
        Selecione um cadastro para começar:
      </p>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
        {SHORTCUTS.map((item) =>
          item.ready ? (
            <Link
              key={item.to}
              to={item.to}
              style={{
                padding: '12px 20px',
                background: '#005a8d',
                color: '#ffffff',
                borderRadius: 6,
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: 14,
              }}
            >
              {item.label}
            </Link>
          ) : (
            <span
              key={item.to}
              title="Em breve"
              style={{
                padding: '12px 20px',
                background: '#e5e7eb',
                color: '#6b7280',
                borderRadius: 6,
                fontWeight: 600,
                fontSize: 14,
                cursor: 'not-allowed',
              }}
            >
              {item.label} (em breve)
            </span>
          )
        )}
      </div>
    </div>
  );
}