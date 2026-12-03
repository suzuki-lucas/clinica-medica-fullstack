const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const BASE_MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

// value e onChange usam 'HH:mm' (onChange recebe a string, não o evento)
export default function TimeInput({ value, onChange, disabled, className, ...rest }) {
  const [hour, minute] = value ? value.split(':') : ['', ''];

  // garante que um minuto já salvo (ex.: 07) apareça mesmo fora do passo de 5
  const minutes = minute && !BASE_MINUTES.includes(minute)
    ? [...BASE_MINUTES, minute].sort()
    : BASE_MINUTES;

  const change = (h, m) => onChange(h ? `${h}:${m || '00'}` : '');

  return (
    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
      <select
        {...rest}
        aria-label="Hora"
        value={hour}
        onChange={(e) => change(e.target.value, minute)}
        disabled={disabled}
        className={className}
      >
        <option value="">--</option>
        {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span>:</span>
      <select
        aria-label="Minuto"
        value={minute}
        onChange={(e) => change(hour, e.target.value)}
        disabled={disabled || !hour}
        className={className}
      >
        {!hour && <option value="">--</option>}
        {minutes.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </div>
  );
}