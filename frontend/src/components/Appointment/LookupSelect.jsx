import { useEffect, useRef, useState } from 'react';

export default function LookupSelect({
  id,
  label,
  value,
  onChange,
  fetchOptions,
  emptyLabel,
  required,
  disabled,
  error,
  refreshKey = 0,
}) {
  const [text, setText] = useState('');
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const requestId = useRef(0);
  const timer = useRef(null);

  useEffect(() => {
    if (!value) setText('');
  }, [value, refreshKey]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function search(term) {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const current = ++requestId.current;
      setLoading(true);
      try {
        const result = await fetchOptions(term.trim());
        if (current === requestId.current) {
          setOptions(result.slice(0, 8));
          setActive(-1);
        }
      } catch {
        if (current === requestId.current) setOptions([]);
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    }, 250);
  }

  function handleChange(e) {
    const next = e.target.value;
    setText(next);
    setOpen(true);
    if (value) onChange(''); // mudou o texto: a escolha anterior deixa de valer
    search(next);
  }

  function handleFocus() {
    setOpen(true);
    search(text);
  }

  function choose(option) {
    onChange(option.value);
    setText(option.label);
    setOpen(false);
  }

  function clear() {
    setText('');
    setOptions([]);
    onChange('');
    setOpen(false);
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open && active >= 0 && options[active]) {
      e.preventDefault(); // não envia o formulário, só escolhe
      choose(options[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const typedWithoutChoice = Boolean(text.trim()) && !value;

  return (
    <div className="field lookup">
      <label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </label>

      <div className="lookup-box">
        <input
          id={id}
          type="text"
          autoComplete="off"
          value={text}
          placeholder={emptyLabel}
          disabled={disabled}
          className={error ? 'invalid' : ''}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
        />

        {text && !disabled && (
          <button
            type="button"
            className="lookup-clear"
            aria-label={`Limpar ${label}`}
            title="Limpar"
            // mousedown + preventDefault: o clique funciona antes do campo perder o foco
            onMouseDown={(e) => {
              e.preventDefault();
              clear();
            }}
          >
            ×
          </button>
        )}

        {open && (
          <ul className="lookup-list" role="listbox">
            {loading && <li className="lookup-info">Buscando...</li>}
            {!loading && options.length === 0 && (
              <li className="lookup-info">Nenhum resultado.</li>
            )}
            {options.map((option, index) => (
              <li
                key={option.value}
                role="option"
                aria-selected={option.value === value}
                className={`lookup-option${index === active ? ' active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(option);
                }}
              >
                {option.label}
              </li>
            ))}
          </ul>
        )}
      </div>

      {typedWithoutChoice && !open && (
        <p className="field-hint">Escolha uma das opções da lista.</p>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}