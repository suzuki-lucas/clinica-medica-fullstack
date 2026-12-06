import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { listAppointments } from '../../services/appointmentService';
import { patientService } from '../../services/patientService';
import { doctorService } from '../../services/doctorService';
import { specialtyService } from '../../services/specialtyService';
import './Dashboard.css';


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

const ROLES = { receptionist: 'Recepcionista', doctor: 'Médico' };

const SHORTCUTS = [
  { label: 'Agendar / Ver consultas', to: '/appointments', roles: ['receptionist'] },
  { label: 'Minhas consultas', to: '/appointments', roles: ['doctor'] },
  { label: 'Pacientes', to: '/patients', roles: ['receptionist'] },
  { label: 'Médicos', to: '/doctors', roles: ['receptionist'] },
  { label: 'Especialidades', to: '/specialties', roles: ['receptionist'] },
];

function todayInClinic() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function patientName(a) {
  return a.patient?.name ?? a.patientName ?? 'Paciente';
}
function doctorName(a) {
  return a.doctor?.name ?? a.doctorName ?? 'Médico';
}

function shortDate(date) {
  const [, month, day] = String(date).split('-');
  return `${day}/${month}`;
}

function showCount(result) {
  if (!result) return '-';
  return result.count >= 100 ? '100+' : String(result.count);
}

export default function Dashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({});
  const [upcoming, setUpcoming] = useState([]);
  const [todayCount, setTodayCount] = useState(0);
  const [error, setError] = useState('');

  const isDoctor = user.role === 'doctor';

  useEffect(() => {
    let active = true;

    async function load() {
      const today = todayInClinic();

      // médico só vê as consultas dele; recepcionista vê todas
      const filters = { limit: 100 };
      if (isDoctor && user.doctorId) filters.doctorId = user.doctorId;

      // allSettled: se uma chamada falhar, as outras ainda aparecem
      const [appts, patients, doctors, specialties] = await Promise.allSettled([
        listAppointments(filters),
        patientService.list({ limit: 100 }),
        doctorService.list({ limit: 100 }),
        specialtyService.list({ limit: 100 }),
      ]);

      if (!active) return;

      if (appts.status === 'fulfilled') {
        const weekLimit = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
          .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

        const future = appts.value.items
          .filter((a) => a.status === 'scheduled' && a.date >= today && a.date <= weekLimit)
          .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

        setTodayCount(future.filter((a) => a.date === today).length);
        setUpcoming(future.slice(0, 6));
      } else {
        setError('Não foi possível carregar as consultas.');
      }

      setStats({
        patients: patients.status === 'fulfilled' ? patients.value : null,
        doctors: doctors.status === 'fulfilled' ? doctors.value : null,
        specialties: specialties.status === 'fulfilled' ? specialties.value : null,
      });
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [isDoctor, user.doctorId]);

   const dateText = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  });

  return (
    <div className="dash">
      <h2>Olá, {user.name}!</h2>
      <p className="dash-sub">
        {dateText} · {ROLES[user.role] || user.role}
      </p>

      {error && <div className="dash-error">{error}</div>}

      <div className="dash-stats">
        <div className="stat-card">
          <div className="stat-number">{loading ? '...' : todayCount}</div>
          <div className="stat-label">{isDoctor ? 'Suas consultas hoje' : 'Consultas hoje'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-number">{loading ? '...' : showCount(stats.patients)}</div>
          <div className="stat-label">Pacientes</div>
        </div>
        <div className="stat-card">
          <div className="stat-number">{loading ? '...' : showCount(stats.doctors)}</div>
          <div className="stat-label">Médicos</div>
        </div>
        <div className="stat-card">
          <div className="stat-number">{loading ? '...' : showCount(stats.specialties)}</div>
          <div className="stat-label">Especialidades</div>
        </div>
      </div>

      <div className="dash-grid">
        <section className="dash-box">
          <h3>{isDoctor ? 'Suas próximas consultas' : 'Próximas consultas'}</h3>

          {loading && <p className="dash-loading">Carregando...</p>}

          {!loading && upcoming.length === 0 && (
            <p className="dash-empty">Nenhuma consulta agendada por enquanto.</p>
          )}

          {upcoming.map((a) => (
            <div className="appt-item" key={a.id}>
              <div className="appt-time">
                {a.time}
                <small>{shortDate(a.date)}</small>
              </div>
              <div>
                <div className="appt-patient">{patientName(a)}</div>
                <div className="appt-doctor">Dr(a). {doctorName(a)}</div>
              </div>
            </div>
          ))}
        </section>

        <section className="dash-box">
          <h3>Acesso rápido</h3>
          {SHORTCUTS.map((item) => (
            <Link key={item.to} to={item.to} className="shortcut">
              {item.label}
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}