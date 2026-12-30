/* Refined thin-stroke SVG icon set matching VELORA luxury aesthetic */
window.VeloraIcons = (function () {
  const mk = (paths) => (props = {}) => {
    const { className = "w-5 h-5", strokeWidth = 1.5, fill = "none", ...rest } = props;
    return React.createElement(
      "svg",
      {
        viewBox: "0 0 24 24",
        fill,
        stroke: "currentColor",
        strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        className,
        ...rest,
      },
      ...paths.map((el, i) => React.cloneElement(el, { key: i }))
    );
  };

  const p = (d) => React.createElement("path", { d });
  const c = (cx, cy, r) => React.createElement("circle", { cx, cy, r });
  const rect = (x, y, width, height, rx = 2) =>
    React.createElement("rect", { x, y, width, height, rx });

  return {
    Cart: mk([
      p("M3 4h2l2.1 10.5a2 2 0 0 0 2 1.5h7.8a2 2 0 0 0 2-1.6L21 7H6"),
      c(9.5, 19.5, 1.25),
      c(17.5, 19.5, 1.25),
    ]),
    ArrowDown: mk([p("M12 4v15"), p("m7 14 5 5 5-5")]),
    ArrowRight: mk([p("M4 12h15"), p("m13 6 6 6-6 6")]),
    ArrowLeft: mk([p("M20 12H5"), p("m11 6-6 6 6 6")]),
    ChevronDown: mk([p("m6 9 6 6 6-6")]),
    ChevronUp: mk([p("m18 15-6-6-6 6")]),
    X: mk([p("M18 6 6 18"), p("m6 6 12 12")]),
    Plus: mk([p("M12 5v14"), p("M5 12h14")]),
    Minus: mk([p("M5 12h14")]),
    Menu: mk([p("M4 7h16"), p("M4 12h16"), p("M4 17h16")]),
    Upload: mk([p("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"), p("m17 8-5-5-5 5"), p("M12 3v12")]),
    Check: mk([p("m5 12 5 5L20 7")]),
    Trash: mk([p("M3 6h18"), p("M8 6V4h8v2"), p("M19 6l-1 14H6L5 6")]),
    Edit: mk([p("M12 20h9"), p("M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z")]),
    User: mk([c(12, 8, 4), p("M4 20c1.6-4 14.4-4 16 0")]),
    Logout: mk([p("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"), p("m16 17 5-5-5-5"), p("M21 12H9")]),
    Download: mk([p("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"), p("m7 10 5 5 5-5"), p("M12 15V3")]),
    Search: mk([c(11, 11, 7), p("m20 20-3.5-3.5")]),
    Star: (props = {}) => {
      const { className = "w-4 h-4", filled = true } = props;
      return React.createElement(
        "svg",
        { viewBox: "0 0 24 24", fill: filled ? "currentColor" : "none", stroke: "currentColor", strokeWidth: 1.5, className },
        React.createElement("path", { d: "m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9Z" })
      );
    },
    WhatsApp: mk([
      p("M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5Z"),
      p("M9.2 9.4c.2-.4.5-.5.8-.4l1.1.5c.3.2.4.5.3.8l-.4.8c.5.9 1.3 1.7 2.2 2.2l.8-.4c.3-.1.6 0 .8.3l.5 1.1c.1.3 0 .6-.4.8-.6.4-1.5.5-2.3.1-1.7-.7-3.4-2.4-4.1-4.1-.4-.8-.3-1.7.1-2.3Z"),
    ]),
    Instagram: mk([rect(3, 3, 18, 18, 5), c(12, 12, 4), c(17.4, 6.6, 0.7)]),
    MapPin: mk([p("M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12Z"), c(12, 10, 2.5)]),
    Phone: mk([p("M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.6a2 2 0 0 1-.5 2.1L8 9.7a16 16 0 0 0 6.3 6.3l1.3-1.3a2 2 0 0 1 2.1-.5c.8.3 1.7.6 2.6.7a2 2 0 0 1 1.7 2Z")]),
    Mail: mk([rect(3, 5, 18, 14, 2), p("m3 7 9 6 9-6")]),
    Clock: mk([c(12, 12, 9), p("M12 7v5l3 2")]),
    Shield: mk([p("M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Z"), p("m9 12 2 2 4-4")]),
    Sparkles: mk([p("m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5Z")]),
    Image: mk([rect(3, 4, 18, 16, 2), c(9, 10, 1.5), p("m21 16-5-5-9 9")]),
    FileText: mk([p("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"), p("M14 2v6h6"), p("M8 13h8"), p("M8 17h5")]),
  };
})();
