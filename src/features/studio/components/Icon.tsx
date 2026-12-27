const paths = {
  tiles: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  center: "M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M7.5 12a4.5 4.5 0 1 1 9 0 4.5 4.5 0 1 1-9 0",
  grid: "M4 5h16l2 14H2L4 5m5 0-1 14m7-14 1 14M3.5 9H20.5M3 13.5h18",
  handles:
    "M7 5a2 2 0 1 0 0 .01M21 9a2 2 0 1 0 0 .01M11 19a2 2 0 1 0 0 .01M7 6l10 3M10.5 17.5l7-7M5.5 7l3 10",
  external: "M14 4h6v6m0-6L10 14m-1-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4",
  retry: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  expand: "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
  prev: "m15 5-7 7 7 7",
  next: "m9 5 7 7-7 7",
  close: "m5 5 14 14M5 19 19 5",
  joints: "M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0m2 2v8m-8-2 4-3h8l4 3M8 21l4-6 4 6",
  adjust:
    "M4 8h4m5 0h7M4 16h9m5 0h2M8 8a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0m5 8a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0",
  photo: "M4 4h16v16H4zM4 16l6-6 5 5 2-2 3 3M15 8h1",
  pinFilled: "m15 3 6 6-2 1-4 5v3l-9-9h3l5-4zM10 14l-7 7",
  edit: "m14 5 5 5M4 20l5-1L21 7a1.5 1.5 0 0 0 0-2l-2-2a1.5 1.5 0 0 0-2 0L5 15z",
  undo: "M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7",
  redo: "m15 5 6 6-6 6m6-6H10a7 7 0 0 0-7 7",
  focus: "M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5",
  panels: "M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1Zm4 0v16m8-16v16",
  save: "M4 3h12l5 5v12q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM8 3v6h7V3M7 21v-8h10v8",
  download: "M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4",
  mirror: "M12 2v3m0 5v4m0 5v3M8 5 2 18h6zm8 0 6 13h-6z",
  reset: "M3 10a9 9 0 1 1 1 7M3 4v6h6",
  pin: "m15 3 6 6m-1-1-5 5v4l-1 1-8-8 1-1h4l5-5M10 14l-7 7",
  upload: "M12 16V3M7 8l5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6",
  orbit:
    "M8 7c-3 .8-6 2.4-6 5 0 3 4.4 5.5 10 5.5S22 15 22 12c0-2.6-3-4.2-6-5M6 4l3 3-3 3m9 2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  mouse: "M5 10a7 7 0 1 1 14 0v4a7 7 0 1 1-14 0zm7-3v4",
  drag: "M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
  check: "M5 12l5 5 9-10",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} fill={name === "pinFilled" ? "currentColor" : "none"} />
    </svg>
  );
}
