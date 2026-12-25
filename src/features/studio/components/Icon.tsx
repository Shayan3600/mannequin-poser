const paths = {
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
      <path d={paths[name]} />
    </svg>
  );
}
