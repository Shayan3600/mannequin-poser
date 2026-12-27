import { lazy, Suspense, useCallback, useReducer, useRef, useState } from "react";
import type { ReferenceImage } from "../inspiration/referenceTypes";
import type { CanonicalPose2D } from "../pose-matching";
import { Icon } from "./components/Icon";
import { InspirationPanel } from "./components/InspirationPanel";
import { JointControls, StanceControls } from "./components/JointControls";
import { PoseHistory } from "./components/PoseHistory";
import { PoseLibrary } from "./components/PoseLibrary";
import { StudioToolbar } from "./components/StudioToolbar";
import { getPosePreset } from "./model/posePresets";
import { describePoseForSearch } from "./model/poseSearchQuery";
import type { JointId, PosePresetId, RotationAxis } from "./model/poseTypes";
import { createInitialDocument, createStudioState, studioReducer } from "./model/studioReducer";
import { exportPosePng } from "./services/exportPosePng";
import { type CameraSnapshot, loadProject, saveProject } from "./services/localProjectStore";
import { describeBreadth } from "./studioData";
import "./studio.css";

const MannequinViewport = lazy(() =>
  import("./scene/MannequinViewport").then((module) => ({
    default: module.MannequinViewport,
  })),
);

export function StudioPage() {
  const [restoredProject] = useState(() => loadProject());
  const [studio, dispatch] = useReducer(
    studioReducer,
    restoredProject?.pose ?? createInitialDocument(new Date().toISOString()),
    createStudioState,
  );
  const [breadth, setBreadth] = useState(50);
  const [pinnedReferences, setPinnedReferences] = useState<ReferenceImage[]>(
    restoredProject?.pinnedReferences ?? [],
  );
  const [saveStatus, setSaveStatus] = useState(
    restoredProject ? "Restored local draft" : "Unsaved changes",
  );
  const [canExport, setCanExport] = useState(false);
  const [mobileTool, setMobileTool] = useState("Poses");
  const [focusMode, setFocusMode] = useState(false);
  const [mannequinPose, setMannequinPose] = useState<CanonicalPose2D | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<CameraSnapshot | undefined>(restoredProject?.camera);

  const now = () => new Date().toISOString();
  const markUnsaved = () => setSaveStatus("Unsaved changes");
  const currentPreset = studio.present.currentPresetId
    ? getPosePreset(studio.present.currentPresetId)
    : null;
  const poseLabel = currentPreset?.label ?? "Custom";
  const searchQuery = currentPreset?.searchQuery ?? describePoseForSearch(studio.present.frame);

  const selectPreset = (presetId: PosePresetId) => {
    dispatch({ type: "applyPreset", presetId, updatedAt: now() });
    markUnsaved();
  };

  const updateJoint = (jointId: JointId, value: number, axis: RotationAxis) => {
    dispatch({ type: "updateJoint", jointId, value, axis, updatedAt: now() });
    markUnsaved();
  };

  const togglePin = (reference: ReferenceImage) => {
    setPinnedReferences((current) =>
      current.some((item) => item.id === reference.id)
        ? current.filter((item) => item.id !== reference.id)
        : [...current, reference],
    );
    if (reference.source !== "local") markUnsaved();
  };

  const handleSave = () => {
    setSaveStatus("Saving…");
    try {
      saveProject({
        schemaVersion: 1,
        pose: studio.present,
        pinnedReferences,
        ...(cameraRef.current ? { camera: cameraRef.current } : {}),
      });
      setSaveStatus("Saved locally");
    } catch {
      setSaveStatus("Save failed — browser storage is unavailable");
    }
  };

  const handleExport = async () => {
    if (!canvasRef.current) return;
    setSaveStatus("Preparing PNG…");
    try {
      await exportPosePng(canvasRef.current, studio.present.title);
      setSaveStatus("PNG exported");
    } catch {
      setSaveStatus("Export failed — try a different browser");
    }
  };

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement) => {
    canvasRef.current = canvas;
    setCanExport(true);
  }, []);

  return (
    <div className="app-shell">
      <button
        className="skip-references"
        type="button"
        onClick={() => {
          setMobileTool("References");
          setFocusMode(false);
          requestAnimationFrame(() => document.getElementById("references")?.focus());
        }}
      >
        Skip to references
      </button>
      <svg className="glass-filter-defs" aria-hidden="true" width="0" height="0">
        <defs>
          <filter
            id="liquid-glass-warp"
            x="-15%"
            y="-25%"
            width="130%"
            height="150%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.014 0.035"
              numOctaves="1"
              seed="7"
              result="glass-noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="glass-noise"
              scale="8"
              xChannelSelector="R"
              yChannelSelector="B"
            />
          </filter>
        </defs>
      </svg>
      <header className="app-header">
        <a className="brand" href="/" aria-label="Mannequin Poser home">
          <img src="/mannequin.svg" width="44" height="40" alt="" />
          <strong>
            Mannequin <span>Poser</span>
          </strong>
        </a>
        <div className="project">
          <label className="project-title">
            <Icon name="edit" />
            <input
              aria-label="Project title"
              value={studio.present.title}
              placeholder="Untitled pose"
              maxLength={80}
              onChange={(event) => {
                dispatch({
                  type: "renameProject",
                  title: event.currentTarget.value,
                  updatedAt: now(),
                });
                markUnsaved();
              }}
            />
          </label>
          <span className="save-status" aria-live="polite">
            {saveStatus}
          </span>
        </div>
        <PoseHistory
          canUndo={studio.past.length > 0}
          canRedo={studio.future.length > 0}
          historyCount={studio.past.length}
          onUndo={() => {
            dispatch({ type: "undo" });
            markUnsaved();
          }}
          onRedo={() => {
            dispatch({ type: "redo" });
            markUnsaved();
          }}
        />
        <StudioToolbar canExport={canExport} onSave={handleSave} onExport={handleExport} />
      </header>

      <main className={`studio-layout${focusMode ? " is-focus-mode" : ""}`} data-tool={mobileTool}>
        <h1 className="sr-only">{studio.present.title} mannequin posing studio</h1>
        <section className="studio-center" aria-label="3D posing studio">
          <div className="stage">
            <Suspense
              fallback={
                <section
                  className="viewport viewport-loading"
                  aria-labelledby="viewport-loading-title"
                >
                  <div role="status">
                    <span aria-hidden="true" />
                    <strong id="viewport-loading-title">Preparing the 3D studio</strong>
                    <small>The pose tools will be ready in a moment.</small>
                  </div>
                </section>
              }
            >
              <MannequinViewport
                presetId={studio.present.currentPresetId}
                frame={studio.present.frame}
                selectedJoint={studio.selectedJoint}
                onSelectJoint={(jointId) => {
                  dispatch({ type: "selectJoint", jointId });
                  if (mobileTool === "Poses") setMobileTool("Joints");
                }}
                onCanvasReady={handleCanvasReady}
                initialCamera={restoredProject?.camera}
                onCameraChange={(camera, automatic) => {
                  cameraRef.current = camera;
                  if (!automatic) markUnsaved();
                }}
                onPoseProjected={setMannequinPose}
                dragActions={{
                  onPreview: (changes) =>
                    dispatch({ type: "previewJoints", changes, updatedAt: now() }),
                  onCommit: () => {
                    dispatch({ type: "commitEdit" });
                    markUnsaved();
                  },
                  onCancel: () => dispatch({ type: "cancelEdit" }),
                }}
              />
            </Suspense>
            <p className="current-pose">Pose / {poseLabel}</p>
            <button
              className="focus-button"
              type="button"
              aria-pressed={focusMode}
              title={focusMode ? "Show panels" : "Focus view"}
              aria-label={focusMode ? "Panels" : "Focus view"}
              onClick={() => setFocusMode((current) => !current)}
            >
              <Icon name={focusMode ? "panels" : "focus"} />
              <span>{focusMode ? "Panels" : "Focus view"}</span>
            </button>
          </div>
          <StanceControls
            frame={studio.present.frame}
            onToggleFoot={(side) => {
              dispatch({ type: "toggleFoot", side, updatedAt: now() });
              markUnsaved();
            }}
            onHeight={(height) => {
              dispatch({ type: "height", height, updatedAt: now() });
              markUnsaved();
            }}
            onStartEdit={() => dispatch({ type: "startEdit" })}
            onCommitEdit={() => dispatch({ type: "commitEdit" })}
          />
        </section>
        <fieldset className="mobile-tools" aria-label="Studio panels">
          {["Poses", "Joints", "References"].map((tool) => (
            <button
              key={tool}
              type="button"
              aria-pressed={mobileTool === tool}
              onClick={() => setMobileTool(tool)}
            >
              {tool}
            </button>
          ))}
        </fieldset>
        <div className="pose-tools">
          <PoseLibrary selectedPose={studio.present.currentPresetId} onSelectPose={selectPreset} />
          <JointControls
            frame={studio.present.frame}
            selectedJoint={studio.selectedJoint}
            onSelectJoint={(jointId) => dispatch({ type: "selectJoint", jointId })}
            onStartEdit={() => dispatch({ type: "startEdit" })}
            onUpdateJoint={updateJoint}
            onCommitEdit={() => dispatch({ type: "commitEdit" })}
            onReset={() => {
              dispatch({
                type: "previewJoints",
                changes: { [studio.selectedJoint]: [0, 0, 0] },
                updatedAt: now(),
              });
              dispatch({ type: "commitEdit" });
              markUnsaved();
            }}
            onMirror={() => {
              dispatch({ type: "mirror", updatedAt: now() });
              markUnsaved();
            }}
          />
        </div>
        <InspirationPanel
          capture={() => {
            try {
              return canvasRef.current?.toDataURL("image/png");
            } catch {
              return undefined;
            }
          }}
          mannequinPose={mannequinPose}
          poseLabel={poseLabel}
          searchQuery={searchQuery}
          breadth={breadth}
          breadthLabel={describeBreadth(breadth)}
          pinnedReferences={pinnedReferences}
          onBreadthChange={setBreadth}
          onTogglePin={togglePin}
        />
      </main>
    </div>
  );
}
