export function PoseHistory() {
  return (
    <section className="pose-history" aria-label="Pose history">
      <div className="history-actions">
        <button type="button" disabled aria-label="Undo">
          ↶
        </button>
        <button type="button" disabled aria-label="Redo">
          ↷
        </button>
      </div>
      <div className="history-snapshot" aria-current="step">
        <span aria-hidden="true" />
        Current pose
      </div>
      <p>Pose history activates when editing controls are connected.</p>
    </section>
  );
}
