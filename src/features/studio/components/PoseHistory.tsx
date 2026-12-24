interface PoseHistoryProps {
  canUndo: boolean;
  canRedo: boolean;
  historyCount: number;
  onUndo: () => void;
  onRedo: () => void;
}

export function PoseHistory({ canUndo, canRedo, historyCount, onUndo, onRedo }: PoseHistoryProps) {
  return (
    <section className="pose-history" aria-label="Pose history">
      <div className="history-actions">
        <button type="button" disabled={!canUndo} aria-label="Undo" onClick={onUndo}>
          ↶
        </button>
        <button type="button" disabled={!canRedo} aria-label="Redo" onClick={onRedo}>
          ↷
        </button>
      </div>
      <div className="history-snapshot" aria-current="step">
        <span aria-hidden="true" />
        Current pose
      </div>
      <p>
        {historyCount
          ? `${historyCount} recoverable change${historyCount === 1 ? "" : "s"}`
          : "Start posing to build history"}
      </p>
    </section>
  );
}
