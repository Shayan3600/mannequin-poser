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
        aria-label="Save"
        title="Save this pose, camera and public pins in this browser"
        onClick={onSave}
      >
        <Icon name="save" />
        <span>Save</span>
      </button>
      <button
        type="button"
        className="primary-action"
        title="Export PNG"
        aria-label="Export PNG"
        onClick={onExport}
        disabled={!canExport}
      >
        <Icon name="download" />
        <span>Export PNG</span>
      </button>
    </fieldset>
  );
}
