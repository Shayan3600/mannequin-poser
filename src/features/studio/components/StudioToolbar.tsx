interface StudioToolbarProps {
  currentPose: string;
}

export function StudioToolbar({ currentPose }: StudioToolbarProps) {
  return (
    <div className="studio-toolbar" role="toolbar" aria-label="Studio tools">
      <div>
        <p className="eyebrow">Interaction prototype</p>
        <p className="current-pose">Current pose: {currentPose}</p>
      </div>
      <div className="toolbar-actions">
        <button type="button" disabled title="Pose saving will be added in the next milestone.">
          Save
        </button>
        <button type="button" disabled title="Export will be added in the next milestone.">
          Export
        </button>
      </div>
    </div>
  );
}
