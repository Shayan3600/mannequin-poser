import { inspirationCards } from "../studioData";

interface InspirationPanelProps {
  breadth: number;
  breadthLabel: string;
  onBreadthChange: (value: number) => void;
}

export function InspirationPanel({
  breadth,
  breadthLabel,
  onBreadthChange,
}: InspirationPanelProps) {
  return (
    <aside className="panel inspiration-panel" aria-labelledby="inspiration-title">
      <div className="panel-heading">
        <p className="eyebrow">Creative references</p>
        <h2 id="inspiration-title">Inspiration</h2>
      </div>

      <label className="breadth-control">
        <span>Inspiration match breadth</span>
        <input
          type="range"
          min="0"
          max="100"
          value={breadth}
          onChange={(event) => onBreadthChange(event.currentTarget.valueAsNumber)}
        />
        <strong>{breadthLabel}</strong>
      </label>

      <p className="prototype-note">
        Placeholder cards demonstrate explainable matches. Licensed catalog search comes later.
      </p>

      <div className="inspiration-grid">
        {inspirationCards.map((card, index) => (
          <article className={`inspiration-card inspiration-card-${index + 1}`} key={card.id}>
            <div className="inspiration-art" aria-hidden="true" />
            <div className="inspiration-copy">
              <h3>{card.label}</h3>
              <span>{card.reason}</span>
            </div>
          </article>
        ))}
      </div>
    </aside>
  );
}
