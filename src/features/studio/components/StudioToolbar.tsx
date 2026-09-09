interface StudioToolbarProps {
  currentPose: string;
  saveStatus: string;
  canExport: boolean;
  onSave: () => void;
  onExport: () => void;
}

export function StudioToolbar({
  currentPose,
  saveStatus,
  canExport,
  onSave,
  onExport,
}: StudioToolbarProps) {
  return (
    <div className="studio-toolbar" role="toolbar" aria-label="Studio tools">
      <div>
        <p className="eyebrow">Pose workspace</p>
        <p className="current-pose">Current pose: {currentPose}</p>
        <p className="save-status" aria-live="polite">
          {saveStatus}
        </p>
      </div>
      <div className="toolbar-actions">
        <button type="button" onClick={onSave}>
          Save
        </button>
        <button type="button" onClick={onExport} disabled={!canExport}>
          Export
        </button>
      </div>
    </div>
  );
}
