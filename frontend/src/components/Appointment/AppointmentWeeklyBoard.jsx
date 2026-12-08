import { useMemo, useState } from 'react';
import {
    INACTIVE_STATUSES,
    STATUS_LABELS,
    TYPE_LABELS,
    formatDate,
    getAppointmentDuration,
    getAppointmentType,
    getEndTime,
    getWorkWeekDays,
    minutesToTime,
    nowInClinic,
    timeToMinutes,
} from './appointmentUtils';

const START_MINUTE = 7 * 60; // 07:00
const END_MINUTE = 18 * 60 + 30; // 18:30 (cobre atendimentos iniciados às 18:00)
const SLOT_STEP = 30; // faixas clicáveis de 30 em 30 min
const PX_PER_MINUTE = 1.8; // 30 min = 54px, 10 min = 18px (min-height visual 24px)
const TOTAL_HEIGHT = (END_MINUTE - START_MINUTE) * PX_PER_MINUTE;

const TIME_SLOTS = [];
for (let m = START_MINUTE; m < END_MINUTE; m += SLOT_STEP) {
    TIME_SLOTS.push(m);
}

// Distribui atendimentos simultâneos (ex.: médicos diferentes no mesmo horário) em colunas lado a lado
function layoutDayEvents(dayAppointments) {
    const sorted = [...dayAppointments]
        .map((appt) => {
            const start = timeToMinutes(appt.time);
            const duration = getAppointmentDuration(appt);
            return { appt, start, end: start + duration, duration };
        })
        .sort((a, b) => a.start - b.start || b.duration - a.duration);

    const clusters = [];
    let currentCluster = [];
    let clusterEnd = -1;

    for (const item of sorted) {
        if (currentCluster.length === 0 || item.start < clusterEnd) {
            currentCluster.push(item);
            clusterEnd = Math.max(clusterEnd, item.end);
        } else {
            clusters.push(currentCluster);
            currentCluster = [item];
            clusterEnd = item.end;
        }
    }
    if (currentCluster.length > 0) clusters.push(currentCluster);

    const positioned = [];
    for (const cluster of clusters) {
        const laneEnds = [];
        const withLane = cluster.map((item) => {
            let lane = laneEnds.findIndex((end) => end <= item.start);
            if (lane === -1) {
                lane = laneEnds.length;
                laneEnds.push(item.end);
            } else {
                laneEnds[lane] = item.end;
            }
            return { ...item, lane };
        });

        const laneCount = laneEnds.length;
        for (const item of withLane) {
            positioned.push({ ...item, laneCount });
        }
    }
    return positioned;
}

export default function AppointmentWeeklyBoard({
    weekStart,
    appointments,
    loading,
    canCreate,
    onPrevWeek,
    onThisWeek,
    onNextWeek,
    onSelectAppointment,
    onQuickCreate,
}) {
    const [showInactive, setShowInactive] = useState(false);
    const days = useMemo(() => getWorkWeekDays(weekStart), [weekStart]);
    const now = nowInClinic();

    const visibleAppointments = useMemo(
        () =>
            showInactive
                ? appointments
                : appointments.filter((a) => !INACTIVE_STATUSES.includes(a.status)),
        [appointments, showInactive],
    );

    const eventsByDay = useMemo(() => {
        const map = {};
        for (const day of days) {
            map[day.date] = layoutDayEvents(visibleAppointments.filter((a) => a.date === day.date));
        }
        return map;
    }, [days, visibleAppointments]);

    const weekEnd = days[days.length - 1]?.date;

    return (
        <section className="weekly-board" aria-label="Quadro semanal de horários">
            <div className="weekly-toolbar">
                <div className="weekly-nav">
                    <button type="button" className="btn btn-secondary btn-small" onClick={onPrevWeek}>
                        ← Semana anterior
                    </button>
                    <button type="button" className="btn btn-secondary btn-small" onClick={onThisWeek}>
                        Esta semana
                    </button>
                    <button type="button" className="btn btn-secondary btn-small" onClick={onNextWeek}>
                        Próxima semana →
                    </button>
                </div>

                <strong className="weekly-range" aria-live="polite">
                    {formatDate(weekStart)} a {formatDate(weekEnd)}
                </strong>

                <div className="weekly-legend">
                    <span className="legend-item">
                        <span className="legend-dot legend-consultation" /> Consulta (30 min)
                    </span>
                    <span className="legend-item">
                        <span className="legend-dot legend-return" /> Retorno (10 min)
                    </span>
                    <label className="weekly-checkbox">
                        <input
                            type="checkbox"
                            checked={showInactive}
                            onChange={(e) => setShowInactive(e.target.checked)}
                        />
                        Mostrar canceladas/faltas
                    </label>
                </div>
            </div>

            {canCreate && (
                <p className="weekly-tip">
                    Clique em um horário livre para abrir um encaixe rápido (ou clique em um agendamento para
                    ver detalhes).
                </p>
            )}

            {loading ? (
                <div className="loading-state">Carregando agenda da semana...</div>
            ) : (
                <div className="weekly-scroll">
                    <div className="weekly-grid">
                        {/* Cabeçalho fixo dos dias */}
                        <div className="weekly-header-corner">Hora</div>
                        {days.map((day) => (
                            <div
                                key={day.date}
                                className={`weekly-day-header ${day.date === now.date ? 'is-today' : ''}`}
                                aria-current={day.date === now.date ? 'date' : undefined}
                            >
                                <span>{day.shortName}</span>
                                <small>{day.dayMonth}</small>
                            </div>
                        ))}

                        {/* Coluna de horários */}
                        <div className="weekly-time-col" style={{ height: TOTAL_HEIGHT }} aria-hidden="true">
                            {TIME_SLOTS.map((min) => (
                                <div
                                    key={min}
                                    className="weekly-time-label"
                                    style={{ height: SLOT_STEP * PX_PER_MINUTE }}
                                >
                                    {minutesToTime(min)}
                                </div>
                            ))}
                        </div>

                        {/* Colunas de Segunda a Sexta */}
                        {days.map((day) => (
                            <div
                                key={day.date}
                                className={`weekly-day-col ${day.date === now.date ? 'is-today' : ''}`}
                                style={{ height: TOTAL_HEIGHT }}
                            >
                                {/* Faixas clicáveis para encaixe rápido */}
                                {TIME_SLOTS.map((min) => {
                                    const slotTime = minutesToTime(min);
                                    const isPast =
                                        day.date < now.date || (day.date === now.date && slotTime <= now.time);
                                    const clickable = canCreate && !isPast;

                                    return (
                                        <button
                                            key={min}
                                            type="button"
                                            className={`weekly-slot ${min % 60 === 0 ? 'is-hour' : ''} ${clickable ? 'is-clickable' : ''
                                                }`}
                                            style={{ height: SLOT_STEP * PX_PER_MINUTE }}
                                            disabled={!clickable}
                                            onClick={() => clickable && onQuickCreate(day.date, slotTime)}
                                            aria-label={
                                                clickable
                                                    ? `Novo agendamento em ${day.shortName} ${day.dayMonth} às ${slotTime}`
                                                    : `${day.shortName} ${day.dayMonth} às ${slotTime}`
                                            }
                                        >
                                            {clickable && <span className="weekly-slot-hint">+ {slotTime}</span>}
                                        </button>
                                    );
                                })}

                                {/* Blocos de consultas e retornos */}
                                {(eventsByDay[day.date] ?? []).map(({ appt, start, duration, lane, laneCount }) => {
                                    const type = getAppointmentType(appt);
                                    const top = Math.max(0, (start - START_MINUTE) * PX_PER_MINUTE);
                                    const rawHeight = duration * PX_PER_MINUTE;
                                    const height = Math.max(24, rawHeight - 2);
                                    const widthPct = 100 / laneCount;
                                    const leftPct = lane * widthPct;
                                    const endTime = getEndTime(appt.time, duration);
                                    const isCompact = duration <= 15;
                                    const isInactive = INACTIVE_STATUSES.includes(appt.status);

                                    return (
                                        <button
                                            key={appt.id}
                                            type="button"
                                            className={`weekly-event weekly-event-${type} ${isCompact ? 'is-compact' : ''
                                                } ${isInactive ? 'is-inactive' : ''}`}
                                            style={{
                                                top,
                                                height,
                                                left: `calc(${leftPct}% + 2px)`,
                                                width: `calc(${widthPct}% - 4px)`,
                                            }}
                                            onClick={() => onSelectAppointment(appt)}
                                            title={`${TYPE_LABELS[type]} (${duration} min) · ${appt.time}–${endTime}\nPaciente: ${appt.patient.name}\nMédico: ${appt.doctor.name}\nStatus: ${STATUS_LABELS[appt.status] ?? appt.status}`}
                                            aria-label={`${TYPE_LABELS[type]} de ${appt.patient.name} com ${appt.doctor.name} em ${day.shortName} ${day.dayMonth} das ${appt.time} às ${endTime}`}
                                        >
                                            <span className="weekly-event-time">
                                                {appt.time}–{endTime} · {TYPE_LABELS[type]}
                                            </span>
                                            <span className="weekly-event-patient">{appt.patient.name}</span>
                                            {!isCompact && (
                                                <span className="weekly-event-doctor">{appt.doctor.name}</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}
