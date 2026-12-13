(function () {
  "use strict";
  const choices = [
    ["rain", "น้ำฝน"],
    ["irrigation", "ระบบชลประทาน"],
    ["surface", "แม่น้ำ / ลำห้วย / คลองธรรมชาติ"],
    ["pond", "สระ / บ่อกักเก็บน้ำ"],
    ["groundwater", "น้ำบาดาล"],
    ["other", "อื่น ๆ"],
  ];

  function read(container) {
    const waterSources = [...container.querySelectorAll('input[name="waterSources"]:checked')]
      .map((input) => input.value);
    return { waterSources, waterSourceOther: waterSources.includes("other")
      ? (container.querySelector('input[name="waterSourceOther"]')?.value || "").trim() : null };
  }

  function create(initial = {}) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "parcel-water-field parcel-form-section";
    const legend = document.createElement("legend");
    legend.textContent = "การใช้น้ำในแปลง";
    const help = document.createElement("p");
    help.className = "parcel-name-help";
    help.textContent = "เลือกได้หลายข้อ";
    const options = document.createElement("div");
    options.className = "parcel-water-options";
    let otherCheckbox;
    choices.forEach(([code, text]) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "waterSources";
      input.value = code;
      input.checked = Array.isArray(initial.waterSources) && initial.waterSources.includes(code);
      const caption = document.createElement("span");
      caption.textContent = text;
      label.append(input, caption);
      options.appendChild(label);
      if (code === "other") otherCheckbox = input;
    });
    const otherLabel = document.createElement("label");
    otherLabel.className = "parcel-water-other";
    const caption = document.createElement("span");
    caption.textContent = "ระบุแหล่งน้ำอื่น ๆ";
    const otherInput = document.createElement("input");
    otherInput.type = "text";
    otherInput.name = "waterSourceOther";
    otherInput.maxLength = 200;
    otherInput.value = initial.waterSourceOther || "";
    otherInput.placeholder = "เช่น ซื้อน้ำจากรถบรรทุกน้ำ";
    otherLabel.append(caption, otherInput);
    function syncOther() {
      otherLabel.hidden = !otherCheckbox.checked;
      otherInput.disabled = !otherCheckbox.checked;
      otherInput.required = otherCheckbox.checked;
    }
    otherCheckbox.addEventListener("change", syncOther);
    syncOther();
    fieldset.append(legend, help, options, otherLabel);
    return { element: fieldset, read: () => read(fieldset), validate: () => {
      if (otherCheckbox.checked && !otherInput.value.trim()) {
        otherInput.focus();
        return "กรุณาระบุแหล่งน้ำอื่น ๆ";
      }
      return "";
    } };
  }

  function format(parcel = {}) {
    const labels = choices.filter(([code]) => parcel.waterSources?.includes(code))
      .map(([code, label]) => code === "other" && parcel.waterSourceOther
        ? `อื่น ๆ: ${parcel.waterSourceOther}` : label);
    return labels.join(", ") || "ยังไม่ระบุ";
  }

  window.MapParcelWater = { create, read, format };
})();
