export function DetailPanel({ title, loading, error, fields = [], onClose }) {
  if (!loading && !error && fields.length === 0) return null;

  return (
    <section className="crud-card" aria-label={title}>
      <div className="crud-header" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <button type="button" className="crud-btn crud-btn-secondary" onClick={onClose}>
          Fechar detalhes
        </button>
      </div>

      {loading && <p>Carregando detalhes...</p>}
      {error && <p style={{ color: '#991b1b' }}>{error}</p>}

      {!loading && !error && (
        <div className="crud-detail-list">
          {fields.map((item) => (
            <div key={item.label}>
              <strong style={{ display: 'block', fontSize: 12, color: '#6b7280' }}>
                {item.label}
              </strong>
              <span>{item.value || '-'}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
