import { Icon } from "./Icon";

interface StudioToolbarProps {
  canExport: boolean;
  onSave: () => void;
  onExport: () => void;
}

export function StudioToolbar({ canExport, onSave, onExport }: StudioToolbarProps) {
  return (
    <fieldset className="studio-toolbar" aria-label="Studio tools">
      <button
        type="button"
        title="Save this pose, camera and public pins in this browser"
        onClick={onSave}
      >
        <Icon name="save" />
        Save
      </button>
      <button type="button" className="primary-action" onClick={onExport} disabled={!canExport}>
        <Icon name="download" />
        Export PNG
      </button>
    </fieldset>
  );
}
