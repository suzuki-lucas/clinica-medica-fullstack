export function FeedbackBanner({ type = 'error', message, onClose }) {
  if (!message) return null;

  const className =
    type === 'success' ? 'crud-banner crud-banner-success' : 'crud-banner crud-banner-error';

  return (
    <div className={className} role={type === 'error' ? 'alert' : 'status'}>
      <span>{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          style={{
            float: 'right',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 'bold',
          }}
          aria-label="Fechar mensagem"
        >
          ×
        </button>
      )}
    </div>
  );
}
