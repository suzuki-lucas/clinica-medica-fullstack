import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import { listAppointments } from '../../services/appointmentService';
import { STATUS_LABELS, nowInClinic } from '../../components/Appointment/appointmentUtils';
import '../../components/Appointment/Appointment.css';
import './Dashboard.css';

const ROLES = { receptionist: 'Recepcionista', doctor: 'Médico' };

// mesmas cores das etiquetas de status
const STATUS_COLORS = {
  scheduled: '#5aaee0',
  confirmed: '#3fae6a',
  checked_in: '#e0a21b',
  in_progress: '#7b6bd6',
  completed: '#1f8a4c',
  cancelled: '#9aa5b1',
  no_show: '#d9534f',
};

function addDays(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// "2026-12-05" -> "05/12"
function shortDate(date) {
  const [, m, d] = date.split('-');
  return `${d}/${m}`;
}

// a API devolve no máximo 100 por chamada, então busco 60 dias em 4 pedaços de 15 dias
async function loadWindow(today) {
  const ranges = [
    [addDays(today, -30), addDays(today, -16)],
    [addDays(today, -15), addDays(today, -1)],
    [today, addDays(today, 14)],
    [addDays(today, 15), addDays(today, 29)],
  ];

  const results = await Promise.all(
    ranges.map(([from, to]) => listAppointments({ from, to, limit: 100 })),
  );

  const map = new Map();
  let truncated = false;
  results.forEach((r) => {
    if (r.items.length >= 100) truncated = true;
    r.items.forEach((a) => map.set(a.id, a));
  });

  return { items: [...map.values()], truncated };
}

function StatCard({ value, label, hint }) {
  return (
    <div className="stat-card">
      <div className="stat-number">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const isDoctor = user.role === 'doctor';
  const today = nowInClinic().date;

  const [appointments, setAppointments] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    loadWindow(today)
      .then((result) => {
        if (!active) return;
        setAppointments(result.items);
        setTruncated(result.truncated);
      })
      .catch(() => active && setError('Não foi possível carregar as métricas.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [today]);

  const metrics = useMemo(() => {
    const monthStart = addDays(today, -29);

    const todayCount = appointments.filter(
      (a) => a.date === today && !['cancelled', 'no_show'].includes(a.status),
    ).length;

    const waiting = appointments.filter(
      (a) => a.date === today && ['confirmed', 'checked_in'].includes(a.status),
    ).length;

    const past = appointments.filter((a) => a.date >= monthStart && a.date <= today);
    const completed = past.filter((a) => a.status === 'completed').length;
    const noShow = past.filter((a) => a.status === 'no_show').length;
    const attended = completed + noShow;
    const noShowRate = attended === 0 ? 0 : Math.round((noShow / attended) * 100);

    // consultas por dia: 15 dias atrás até 14 à frente (sem canceladas)
    const perDay = [];
    for (let i = -15; i <= 14; i++) {
      const date = addDays(today, i);
      perDay.push({
        date,
        dia: shortDate(date),
        consultas: appointments.filter((a) => a.date === date && a.status !== 'cancelled').length,
      });
    }

    const byStatus = Object.keys(STATUS_LABELS)
      .map((key) => ({
        key,
        name: STATUS_LABELS[key],
        value: appointments.filter((a) => a.status === key).length,
      }))
      .filter((s) => s.value > 0);

    const specMap = new Map();
    appointments
      .filter((a) => a.status !== 'cancelled')
      .forEach((a) => {
        const name = a.doctor?.specialty?.name ?? 'Sem especialidade';
        specMap.set(name, (specMap.get(name) ?? 0) + 1);
      });
    const bySpecialty = [...specMap.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const nowTime = nowInClinic().time;
    const next = appointments
      .filter(
        (a) =>
          ['scheduled', 'confirmed', 'checked_in'].includes(a.status) &&
          (a.date > today || (a.date === today && a.time >= nowTime)),
      )
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 6);

    return { todayCount, waiting, completed, noShow, noShowRate, perDay, byStatus, bySpecialty, next };
  }, [appointments, today]);

  const dateText = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  });

  const dash = (value) => (loading ? '...' : value);

  return (
    <div className="dash">
      <h2>Olá, {user.name}!</h2>
      <p className="dash-sub">
        {dateText} · {ROLES[user.role] || user.role}
      </p>

      {error && <div className="dash-error">{error}</div>}
      {truncated && (
        <div className="dash-warning">
          Há muitas consultas no período; alguns números podem estar incompletos.
        </div>
      )}

      <div className="dash-stats">
        <StatCard value={dash(metrics.todayCount)} label={isDoctor ? 'Suas consultas hoje' : 'Consultas hoje'} />
        <StatCard value={dash(metrics.waiting)} label="Aguardando atendimento" hint="confirmadas ou com check-in" />
        <StatCard value={dash(metrics.completed)} label="Finalizadas (30 dias)" />
        <StatCard
          value={dash(`${metrics.noShowRate}%`)}
          label="Taxa de faltas (30 dias)"
          hint={loading ? '' : `${metrics.noShow} faltas`}
        />
      </div>

      <div className="dash-charts">
        <section className="dash-box">
          <h3>Consultas por dia</h3>
          <p className="chart-note">15 dias atrás até 14 dias à frente (sem canceladas)</p>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.perDay} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5eef4" />
                <XAxis dataKey="dia" tick={{ fontSize: 11 }} interval={2} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="consultas" radius={[4, 4, 0, 0]}>
                  {metrics.perDay.map((d) => (
                    <Cell
                      key={d.date}
                      fill={d.date === today ? '#e0a21b' : d.date < today ? '#7fb0cf' : '#005a8d'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-legend">
            <span className="dot" style={{ background: '#7fb0cf' }} /> passado
            <span className="dot" style={{ background: '#e0a21b' }} /> hoje
            <span className="dot" style={{ background: '#005a8d' }} /> futuro
          </p>
        </section>

        <section className="dash-box">
          <h3>Consultas por status</h3>
          <div className="chart-area">
            {metrics.byStatus.length === 0 ? (
              <p className="dash-empty">Sem dados no período.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={metrics.byStatus}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="50%"
                    outerRadius="80%"
                    paddingAngle={2}
                  >
                    {metrics.byStatus.map((s) => (
                      <Cell key={s.key} fill={STATUS_COLORS[s.key]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <ul className="status-legend">
            {metrics.byStatus.map((s) => (
              <li key={s.key}>
                <span className="dot" style={{ background: STATUS_COLORS[s.key] }} />
                {s.name} <strong>{s.value}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="dash-grid">
        <section className="dash-box">
          <h3>{isDoctor ? 'Suas próximas consultas' : 'Próximas consultas'}</h3>

          {loading && <p className="dash-loading">Carregando...</p>}
          {!loading && metrics.next.length === 0 && (
            <p className="dash-empty">Nenhuma consulta agendada por enquanto.</p>
          )}

          {metrics.next.map((a) => (
            <div className="appt-item" key={a.id}>
              <div className="appt-time">
                {a.time}
                <small>{shortDate(a.date)}</small>
              </div>
              <div>
                <div className="appt-patient">{a.patient?.name ?? 'Paciente'}</div>
                <div className="appt-doctor">
                  {a.doctor?.name ?? 'Médico'} · {a.doctor?.specialty?.name ?? ''}
                </div>
              </div>
              <span className={`badge badge-${a.status}`}>{STATUS_LABELS[a.status] ?? a.status}</span>
            </div>
          ))}
        </section>

        {!isDoctor && (
          <section className="dash-box">
            <h3>Especialidades mais procuradas</h3>
            <div className="chart-area">
              {metrics.bySpecialty.length === 0 ? (
                <p className="dash-empty">Sem dados no período.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={metrics.bySpecialty}
                    layout="vertical"
                    margin={{ top: 4, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5eef4" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} domain={[(min) => Math.max(0, Math.floor(min * 0.4)), 'dataMax']} />
                    <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 13 }} interval={0}/>
                    <Tooltip />
                    <Bar dataKey="value" name="Consultas" fill="#005a8d" radius={[0, 4, 4, 0]} barSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}