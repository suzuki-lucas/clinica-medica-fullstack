import { useEffect, useRef, useState } from 'react';

// Seletor com busca por nome. Carrega as opções da API (até 100) e refaz a busca ao digitar.
// fetchOptions(search) deve devolver [{ value, label }].
// refreshKey: mude esse número para forçar o recarregamento da lista.
export default function LookupSelect({
  id,
  label,
  value,
  onChange,
  fetchOptions,
  emptyLabel = 'Selecione',
  searchPlaceholder = 'Buscar por nome',
  required = false,
  disabled = false,
  error,
  refreshKey = 0,
}) {
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // guarda a função mais recente sem refazer a busca a cada render
  const fetchRef = useRef(fetchOptions);
  fetchRef.current = fetchOptions;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);

    const timer = setTimeout(
      async () => {
        try {
          const result = await fetchRef.current(search.trim());
          if (!cancelled) setOptions(result);
        } catch {
          if (!cancelled) setLoadError(true);
        } finally {
          if (!cancelled) setLoading(false);
        }
      },
      search ? 300 : 0,
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, refreshKey, retryKey]);

  // mantém a opção escolhida visível mesmo que a busca atual não a traga
  const fromList = options.find((option) => option.value === value);
  const current = value ? (fromList ?? (selected?.value === value ? selected : null)) : null;
  const shown = current && !fromList ? [current, ...options] : options;

  function handleChange(e) {
    const next = e.target.value;
    setSelected(options.find((option) => option.value === next) ?? null);
    onChange(next);
  }

  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required && ' *'}
      </label>
      <input
        type="search"
        className="lookup-search"
        placeholder={searchPlaceholder}
        aria-label={`Buscar ${label.toLowerCase()}`}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        disabled={disabled}
      />
      <select
        id={id}
        value={value}
        onChange={handleChange}
        disabled={disabled}
        className={error ? 'invalid' : ''}
        aria-invalid={Boolean(error)}
      >
        <option value="">{emptyLabel}</option>
        {shown.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      {loading && <p className="field-hint">Carregando...</p>}
      {loadError && (
        <p className="field-error" role="alert">
          Não foi possível carregar a lista.{' '}
          <button type="button" className="link-button" onClick={() => setRetryKey((k) => k + 1)}>
            Tentar de novo
          </button>
        </p>
      )}
      {!loading && !loadError && search && options.length === 0 && (
        <p className="field-hint">Nenhum resultado para “{search}”.</p>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
