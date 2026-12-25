import { Icon } from "./Icon";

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
      <button
        type="button"
        disabled={!canUndo}
        aria-label="Undo"
        title={canUndo ? `Undo (${historyCount} change${historyCount === 1 ? "" : "s"})` : "Undo"}
        onClick={onUndo}
      >
        <Icon name="undo" />
      </button>
      <button type="button" disabled={!canRedo} aria-label="Redo" title="Redo" onClick={onRedo}>
        <Icon name="redo" />
      </button>
    </section>
  );
}
