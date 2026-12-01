interface StudioToolbarProps {
  currentPose: string;
  saveStatus: string;
  canExport: boolean;
  focusMode: boolean;
  onSave: () => void;
  onExport: () => void;
  onToggleFocus: () => void;
}

export function StudioToolbar({
  currentPose,
  saveStatus,
  canExport,
  focusMode,
  onSave,
  onExport,
  onToggleFocus,
}: StudioToolbarProps) {
  return (
    <div className="studio-toolbar" role="toolbar" aria-label="Studio tools">
      <div>
        <p className="current-pose">Pose / {currentPose}</p>
        <p className="save-status" aria-live="polite">
          {saveStatus}
        </p>
      </div>
      <div className="toolbar-actions">
        <button
          className="focus-button"
          type="button"
          aria-pressed={focusMode}
          onClick={onToggleFocus}
        >
          {focusMode ? "Panels" : "Focus view"}
        </button>
        <button type="button" onClick={onSave}>
          Save
        </button>
        <button className="primary-action" type="button" onClick={onExport} disabled={!canExport}>
          Export PNG
        </button>
      </div>
    </div>
  );
}
