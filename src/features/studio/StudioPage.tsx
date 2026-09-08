import { useState } from "react";
import { InspirationPanel } from "./components/InspirationPanel";
import { PoseHistory } from "./components/PoseHistory";
import { PoseLibrary } from "./components/PoseLibrary";
import { StudioToolbar } from "./components/StudioToolbar";
import { MannequinViewport } from "./scene/MannequinViewport";
import { describeBreadth, type PosePreset } from "./studioData";
import "./studio.css";

export function StudioPage() {
  const [selectedPose, setSelectedPose] = useState<PosePreset>("Neutral");
  const [breadth, setBreadth] = useState(50);

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="brand" href="/" aria-label="Mannequin Poser home">
          <span aria-hidden="true">M</span>
          Mannequin Poser
        </a>
        <div className="project-title">
          <span>Project</span>
          <strong>Untitled pose</strong>
        </div>
        <span className="status-badge">Prototype</span>
      </header>

      <main className="studio-layout">
        <PoseLibrary selectedPose={selectedPose} onSelectPose={setSelectedPose} />
        <section className="studio-center" aria-label="3D posing studio">
          <StudioToolbar currentPose={selectedPose} />
          <MannequinViewport />
          <PoseHistory />
        </section>
        <InspirationPanel
          breadth={breadth}
          breadthLabel={describeBreadth(breadth)}
          onBreadthChange={setBreadth}
        />
      </main>
    </div>
  );
}
