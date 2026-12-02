/*
 * PRÓXIMA ENTREGA (DELETE COM CONFIRMAÇÃO):
 * Componente reutilizável de confirmação antes de excluir especialidade, paciente ou médico.
 *
export function ConfirmDialog({
  open,
  title = 'Confirmar exclusão',
  message,
  confirming = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="crud-card" style={{ maxWidth: 420, width: '90%', margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>{title}</h3>
        <p style={{ fontSize: 14 }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button
            type="button"
            className="crud-btn crud-btn-secondary"
            onClick={onCancel}
            disabled={confirming}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="crud-btn"
            style={{ background: '#b91c1c', color: '#ffffff' }}
            onClick={onConfirm}
            disabled={confirming}
          >
            {confirming ? 'Excluindo...' : 'Excluir'}
          </button>
        </div>
      </div>
    </div>
  );
}
*/
