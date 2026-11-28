import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Logo from '../Logo';
import './Layout.css';

// as telas de cadastro entram nos próximos passos, por enquanto só o início funciona
const MENU = [
  { label: 'Início', to: '/dashboard', ready: true },
  { label: 'Pacientes', to: '/patients', ready: false },
  { label: 'Médicos', to: '/doctors', ready: false },
  { label: 'Especialidades', to: '/specialties', ready: false },
  { label: 'Consultas', to: '/appointments', ready: false },
];

export default function Layout({ children }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await signOut();
    navigate('/login');
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <Logo size={26} />
          <span>Clínica Médica</span>
        </div>

        <nav>
          {MENU.map((item) =>
            item.ready ? (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => (isActive ? 'menu-item active' : 'menu-item')}
              >
                {item.label}
              </NavLink>
            ) : (
              <span key={item.to} className="menu-item disabled" title="Em breve">
                {item.label}
              </span>
            )
          )}
        </nav>

        <div className="sidebar-footer">
          <button className="logout-button" onClick={handleLogout}>
            Sair
          </button>
        </div>
      </aside>

      <main className="content">{children}</main>
    </div>
  );
}