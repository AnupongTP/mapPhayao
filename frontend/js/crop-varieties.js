(function () {
  "use strict";

  // Starter names for data entry, not recommendations for a field or a province.
  const varieties = {
    rice: ["น่าน 59", "ขาวดอกมะลิ 105", "พิษณุโลก 2", "สันป่าตอง 1", "กข-แม่โจ้ 2"],
    maize: ["UP 242", "UP 227", "นครสวรรค์ 3", "นครสวรรค์ 5"],
  };
  const sources = [
    "https://service.ldd.go.th/lpd/node_modules/img/Landusedistrict/2567/r07_pyo_01.pdf",
    "https://pyo-rsc.ricethailand.go.th/",
    "https://www.doa.go.th/fc/nakhonsawan/?p=1166",
  ];
  let nextId = 0;
  const normalize = (value) => value.toLocaleLowerCase("th-TH").replace(/[\s-]+/g, "");

  function attach(input, cropInput) {
    const wrapper = document.createElement("div");
    wrapper.className = "parcel-variety-combobox";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    const list = document.createElement("div");
    list.className = "parcel-variety-options";
    list.id = `parcel-varieties-${++nextId}`;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "พันธุ์ที่ตรงกับคำค้น");
    list.hidden = true;
    const empty = document.createElement("span");
    empty.className = "parcel-name-help";
    empty.setAttribute("role", "status");
    empty.textContent = "ไม่พบในรายการ สามารถใช้ชื่อพันธุ์ที่พิมพ์ได้";
    empty.hidden = true;
    wrapper.append(list, empty);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-label", "พันธุ์");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-haspopup", "listbox");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");
    input.autocomplete = "off";
    let matches = [];
    let active = -1;

    function close() {
      list.hidden = true;
      empty.hidden = true;
      active = -1;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }

    function choose(index) {
      if (!matches[index]) return;
      input.value = matches[index];
      input.removeAttribute("aria-invalid");
      close();
    }

    function render() {
      active = -1;
      input.removeAttribute("aria-activedescendant");
      const query = normalize(input.value.trim());
      matches = (varieties[cropInput.value] || []).filter((name) => normalize(name).includes(query));
      list.replaceChildren();
      matches.forEach((name, index) => {
        const option = document.createElement("div");
        option.id = `${list.id}-${index}`;
        option.className = "parcel-variety-option";
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        option.textContent = name;
        // Keep keyboard focus on the input while choosing with mouse/touch.
        option.addEventListener("pointerdown", (event) => event.preventDefault());
        option.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          choose(index);
        });
        list.appendChild(option);
      });
      list.hidden = matches.length === 0;
      empty.hidden = matches.length !== 0 || !query;
      input.setAttribute("aria-expanded", String(matches.length > 0));
    }

    input.addEventListener("focus", render);
    input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      render();
    });
    input.addEventListener("blur", close);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && (!list.hidden || !empty.hidden)) {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (list.hidden) render();
        if (!matches.length) return;
        active = active < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1)
          : (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
        [...list.children].forEach((option, index) => option.setAttribute("aria-selected", String(index === active)));
        const selected = list.children[active];
        input.setAttribute("aria-activedescendant", selected.id);
        selected.scrollIntoView({ block: "nearest" });
      } else if (event.key === "Enter" && !list.hidden && active >= 0) {
        event.preventDefault();
        event.stopPropagation();
        choose(active);
      } else if (event.key === "Tab") {
        close();
      }
    });
    cropInput.addEventListener("change", () => {
      input.value = "";
      input.removeAttribute("aria-invalid");
      close();
    });
  }

  window.MapCropVarieties = { attach, sources };
})();
