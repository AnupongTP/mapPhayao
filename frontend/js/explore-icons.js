// Glyphs for explore mode, drawn by the rules of docs/design-system-icons.md (set F, soft solid):
// 24x24 mask content, white = solid, black = cut-out. Shared glyphs still come from MapUiIcons.
(function (window) {
  const document = window.document;
  const SOLID = 'fill="#fff"';
  const CUT = 'fill="#000"';
  const line = (color, width) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;

  const GLYPHS = Object.freeze({
    // Compass: look around the map.
    explore: `<circle cx="12" cy="12" r="9.5" ${SOLID}/><path d="M17 7l-3.2 6.8L7 17l3.2-6.8z" ${CUT} stroke="#000" stroke-width="1" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.5" ${SOLID}/>`,
    // Arrow of a navigation app.
    navigate: `<path d="M20.4 3.6L14.2 20l-3.1-7.1L4 9.8z" ${SOLID} stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`,
    // Bent ear of rice with hanging grains.
    rice: `<path d="M6 21.4C6.2 13 9 6.6 17.2 4.4" ${line("#fff", 2.2)}/>`
      + [[18.6, 6.6, -20], [15, 9.4, -14], [11.8, 13.2, -10], [12.6, 4.2, 58], [8.6, 7, 40], [5.4, 11, 22]]
        .map(([x, y, turn]) => `<ellipse cx="${x}" cy="${y}" rx="1.9" ry="3.3" transform="rotate(${turn} ${x} ${y})" ${SOLID}/>`).join(""),
    // Corn cob in its husk.
    maize: `<path d="M12 2.2c3 0 4.8 3.2 4.8 7.6S15 18 12 18s-4.8-3.8-4.8-8.2S9 2.2 12 2.2z" ${SOLID}/>`
      + `<path d="M10.3 4.5v9M13.7 4.5v9M7.5 7h9M7.3 10.2h9.4" ${line("#000", 1.1)}/>`
      + `<path d="M3.6 9.6c5 .8 8 4.6 8.4 12.2-5.6-.6-9-5-8.4-12.2zM20.4 9.6c-5 .8-8 4.6-8.4 12.2 5.6-.6 9-5 8.4-12.2z" ${SOLID} stroke="#000" stroke-width="1.2"/>`,
    // Seedling on a block of earth.
    soil: `<path d="M12 13V7.5" ${line("#fff", 2.2)}/><path d="M12 8.6C7.8 8.8 5.8 6.6 5.6 3c4.2-.2 6.3 1.9 6.4 5.6zM12 7.4c0-3 1.9-4.9 5.6-4.8 0 3.2-1.9 5-5.6 4.8z" ${SOLID}/>`
      + `<rect x="2.5" y="12.6" width="19" height="9" rx="2.6" ${SOLID}/><circle cx="7.2" cy="16" r="1.3" ${CUT}/><circle cx="12.3" cy="18.4" r="1.3" ${CUT}/><circle cx="17" cy="15.8" r="1.3" ${CUT}/>`,
    // Drop sinking into the ground.
    moisture: `<path d="M12 1.8s5.6 5.6 5.6 9.5a5.6 5.6 0 01-11.2 0C6.4 7.4 12 1.8 12 1.8z" ${SOLID}/><path d="M9.2 11.4a2.9 2.9 0 002.5 2.7" ${line("#000", 1.7)}/>`
      + `<path d="M3.5 20.6h17" ${line("#fff", 3)}/>`,
    // Sun behind a rain cloud.
    weather: `<circle cx="8.4" cy="7.8" r="3.7" ${SOLID}/><path d="M8.4 1.8v.6M2.4 7.8H3M4.1 3.5l.5.5M12.7 3.5l-.5.5" ${line("#fff", 2)}/>`
      + `<path d="M8 17.2a3.9 3.9 0 01-.3-7.8 5 5 0 019.5 1A3.5 3.5 0 0117.5 17.2z" ${SOLID} stroke="#000" stroke-width="1.6"/>`
      + `<path d="M8.8 19.4l-.7 2M13 19.4l-.7 2M17.2 19.4l-.7 2" ${line("#fff", 2.2)}/>`,
    // Warning sign.
    hazard: `<path d="M12 4.2l8.6 15.2H3.4z" ${SOLID} stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M12 9.4v4.6" ${line("#000", 2.4)}/><circle cx="12" cy="17.3" r="1.4" ${CUT}/>`,
    // Basin with its water level.
    reservoir: `<path d="M3 5.5V16a4.5 4.5 0 004.5 4.5h9A4.5 4.5 0 0021 16V5.5" ${line("#fff", 2.8)}/>`
      + `<path d="M6 11.2c2-2.2 4-2.2 6 0s4 2.2 6 0V15.5a2.3 2.3 0 01-2.3 2.3H8.3A2.3 2.3 0 016 15.5z" ${SOLID}/>`,
    // Flowing water.
    water: ["6", "12", "18"].map((y) => `<path d="M2.8 ${y}c2.3-2.6 4.6-2.6 6.9 0s4.6 2.6 6.9 0c1.5-1.7 3-2.3 4.6-1.7" ${line("#fff", 3)}/>`).join(""),
    // Baht coin.
    price: `<circle cx="12" cy="12" r="9.5" ${SOLID}/><path d="M9.2 7.6h3.6a2.150 2.150 0 010 4.3H9.2zM9.2 11.9h4.2a2.250 2.250 0 010 4.5H9.2zM11.6 5.6v12.8" ${line("#000", 1.7)}/>`,
  });

  let maskCounter = 0;

  function create(name) {
    if (!GLYPHS[name]) return window.MapUiIcons.create(name);
    const id = `explore-icon-mask-${++maskCounter}`;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    Object.entries({ class: "ui-icon", "data-icon": name, viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" })
      .forEach(([attribute, value]) => icon.setAttribute(attribute, value));
    icon.innerHTML = `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">${GLYPHS[name]}</mask>`
      + `<rect width="24" height="24" fill="currentColor" mask="url(#${id})"/>`;
    return icon;
  }

  function setLabel(element, name, text) {
    const label = document.createElement("span");
    label.textContent = text;
    element.replaceChildren(create(name), label);
    return element;
  }

  window.MapExploreIcons = Object.freeze({ create, setLabel, names: Object.freeze(Object.keys(GLYPHS)) });
})(window);
