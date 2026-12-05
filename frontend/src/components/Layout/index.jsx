import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Logo from '../Logo';
import './Layout.css';

const MENU = [
  { label: 'Início', to: '/dashboard', roles: ['receptionist', 'doctor'] },
  { label: 'Pacientes', to: '/patients', roles: ['receptionist'] },
  { label: 'Médicos', to: '/doctors', roles: ['receptionist'] },
  { label: 'Especialidades', to: '/specialties', roles: ['receptionist'] },
  { label: 'Consultas', to: '/appointments', roles: ['receptionist', 'doctor'] },
];

export default function Layout({ children }) {
  const { user, signOut } = useAuth();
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
          {MENU.filter((item) => item.roles.includes(user.role)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'menu-item active' : 'menu-item')}
            >
              {item.to === '/appointments' && user.role === 'doctor' ? 'Minhas consultas' : item.label}
            </NavLink>
          ))}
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