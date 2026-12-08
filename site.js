(() => {
  "use strict";

  const patterns = [
    { label: "EMAIL", tier: 1, re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
    { label: "IBAN", tier: 1, re: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/g },
    { label: "CREDIT_CARD", tier: 1, re: /\b(?:\d[ -]*?){13,19}\b/g },
    { label: "SSN", tier: 1, re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g },
    { label: "PHONE", tier: 1, re: /(?<!\w)(?:\+\d{1,3}[ .-]?)?(?:\(?\d{2,4}\)?[ .-]?){2,4}\d{2,4}(?!\w)/g },
    { label: "IP_ADDRESS", tier: 1, re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g }
  ];

  const state = {
    examples: [],
    current: null,
    spans: [],
    enabled: new Set(),
    custom: false
  };

  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);

  function selectedLabels() {
    return [...state.enabled].sort();
  }

  function filteredSpans() {
    return state.spans
      .filter(s => state.enabled.has(s.label))
      .sort((a, b) => a.start - b.start || a.end - b.end);
  }

  function applyMask(text, mask) {
    const spans = filteredSpans();
    let cursor = 0;
    let output = "";
    for (const span of spans) {
      if (span.start < cursor || span.start < 0 || span.end > text.length) continue;
      output += text.slice(cursor, span.start);
      output += mask.replaceAll("{label}", span.label);
      cursor = span.end;
    }
    return output + text.slice(cursor);
  }

  function redactedHighlight(text) {
    const spans = filteredSpans();
    let cursor = 0;
    let output = "";
    for (const span of spans) {
      if (span.start < cursor || span.start < 0 || span.end > text.length) continue;
      output += escapeHtml(text.slice(cursor, span.start));
        output += `<mark data-tier="${span.tier}" title="${escapeHtml(span.label)}">[${escapeHtml(span.label)}]</mark>`;
      cursor = span.end;
    }
    return output + escapeHtml(text.slice(cursor));
  }

  function detectLocal(text) {
    const found = [];
    for (const pattern of patterns) {
      pattern.re.lastIndex = 0;
      let match;
      while ((match = pattern.re.exec(text)) !== null) {
        if (!match[0]) {
          pattern.re.lastIndex += 1;
          continue;
        }
        if (pattern.label === "CREDIT_CARD") {
          const digits = match[0].replace(/\D/g, "");
          if (digits.length < 13 || !luhn(digits)) continue;
        }
        found.push({
          label: pattern.label,
          tier: pattern.tier,
          start: match.index,
          end: match.index + match[0].length
        });
      }
    }
    return found
      .sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))
      .filter((span, index, all) => index === 0 || span.start >= all[index - 1].end);
  }

  function luhn(digits) {
    let sum = 0;
    let double = false;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
      let value = Number(digits[i]);
      if (double) {
        value *= 2;
        if (value > 9) value -= 9;
      }
      sum += value;
      double = !double;
    }
    return sum % 10 === 0;
  }

  function renderFilters() {
    const labels = [...new Set(state.spans.map(s => s.label))].sort();
    state.enabled = new Set([...state.enabled].filter(label => labels.includes(label)));
    if (!state.enabled.size) labels.forEach(label => state.enabled.add(label));
    $("filters").replaceChildren(...labels.map(label => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `filter-chip${state.enabled.has(label) ? " on" : ""}`;
      button.textContent = label;
      button.setAttribute("aria-pressed", String(state.enabled.has(label)));
      button.addEventListener("click", () => {
        if (state.enabled.has(label)) state.enabled.delete(label);
        else state.enabled.add(label);
        render();
      });
      return button;
    }));
  }

  function render() {
    const text = $("input").value;
    const spans = filteredSpans();
    $("output").innerHTML = spans.length ? redactedHighlight(text) : escapeHtml(text);
    $("stats").textContent = `${spans.length} ${spans.length === 1 ? "entity" : "entities"} shown · ${selectedLabels().length} labels enabled`;
    const list = $("spans");
    list.replaceChildren(...spans.map(span => {
      const pill = document.createElement("span");
      pill.className = "span-pill";
      pill.textContent = `${span.label} · T${span.tier}`;
      pill.title = `${span.start}:${span.end}`;
      return pill;
    }));
    if (!spans.length) {
      const empty = document.createElement("span");
      empty.className = "span-pill";
      empty.textContent = "No enabled entities";
      list.append(empty);
    }
  }

  function loadExample(id) {
    const example = state.examples.find(item => item.id === id) || state.examples[0];
    if (!example) return;
    state.current = example;
    state.custom = false;
    state.spans = example.spans.map(span => ({ ...span }));
    state.enabled = new Set(state.spans.map(span => span.label));
    $("input").value = example.text;
    $("mode-label").textContent = "Curated replay";
    renderFilters();
    render();
  }

  function redactLocally() {
    const text = $("input").value;
    if (state.custom) {
      state.spans = detectLocal(text);
      state.enabled = new Set(state.spans.map(span => span.label));
      renderFilters();
    }
    render();
  }

  async function copyOutput() {
    const output = applyMask($("input").value, "[{label}]");
    try {
      await navigator.clipboard.writeText(output);
      $("copy").textContent = "Copied ✓";
      setTimeout(() => { $("copy").textContent = "Copy"; }, 1400);
    } catch (_) {
      $("copy").textContent = "Select output manually";
    }
  }

  const components = {
    soc: {
      kicker: "01 · POLARFIRE SoC",
      title: "The FPGA is the filter.",
      copy: "The MPFS095T combines a RISC-V microprocessor subsystem with flash-configured FPGA fabric. In the appliance concept, the fabric performs detection and redaction while the MSS provides the control plane."
    },
    ddr4: {
      kicker: "02 · DDR4 APPLICATION MEMORY",
      title: "External memory is not the detection fabric.",
      copy: "The kit carries 1 GB of DDR4 (Micron MT40A512M16TB-062E, specified at 800 MHz). The appliance architecture places model weights and detection state in on-die FPGA memory after boot; DDR4 serves application and control functions."
    },
    ethernet: {
      kicker: "03 · GIGABIT ETHERNET",
      title: "The network boundary is explicit.",
      copy: "The VSC8221 10/100/1000BASE-T PHY connects to the MSS SGMII interface and the RJ45 jack. Traffic enters through this boundary; detection and redaction happen inside the appliance rather than in an external PII API."
    },
    clocks: {
      kicker: "04 · CLOCK GENERATORS",
      title: "Two reference clocks, separate roles.",
      copy: "A 50 MHz oscillator provides the fabric reference through pin R18. A 125 MHz differential oscillator provides the MSS reference clock. Actual appliance timing depends on the implemented design and place-and-route closure, not the oscillator numbers alone."
    },
    power: {
      kicker: "05 · POWER + DEBUG",
      title: "Development power is not a product power claim.",
      copy: "The kit accepts USB-C 5 V/3 A or a 5 V DC input and includes onboard regulators and FlashPro5 USB-to-JTAG programming. The development board's power input tells us nothing definitive about a productized appliance's wall consumption."
    },
    storage: {
      kicker: "06 · MICROSD STORAGE",
      title: "Removable media for development payloads.",
      copy: "The microSD connector interfaces to MSS bank 4 through voltage translation. It can hold removable software and payloads in the development setup; it is distinct from the on-die memory used by the detection fabric."
    },
    expansion: {
      kicker: "07 · EXPANSION + USER I/O",
      title: "A prototype platform, not the final enclosure.",
      copy: "The kit exposes a 40-pin Raspberry Pi header, mikroBUS, MIPI RX, display connector, LEDs, buttons and DIP switches. A productized appliance would expose only the interfaces required by its deployment and threat model."
    }
  };

  const speedProfiles = {
    t1: {
      docs: 2251.467,
      tokens: null,
      batch: 16,
      caption: "Recorded Tier-1 short gateway result at batch 16, 2026-12-07: 2,251.467 documents/s. Gateway fan-out is not native FPGA batch inference. The animation is a replay, not a live measurement."
    },
    t2: {
      docs: 333.457,
      tokens: 3334.57,
      batch: 16,
      caption: "Recorded Tier-2 10-token gateway result at batch 16, 2026-12-07: 333.457 documents/s and 3,334.57 tokens/s. Gateway fan-out is not native FPGA batch inference. The animation is a replay, not a live measurement."
    }
  };

  let speedRunId = 0;

  function selectComponent(name) {
    const component = components[name];
    if (!component) return;
    document.querySelectorAll("[data-component]").forEach(item => {
      const active = item.dataset.component === name;
      item.classList.toggle("active", active);
      if (item.classList.contains("layer")) item.setAttribute("aria-pressed", String(active));
    });
    document.querySelector(".detail-kicker").textContent = component.kicker;
    $("layer-title").textContent = component.title;
    $("layer-copy").textContent = component.copy;
  }

  function formatNumber(value, digits) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function runSpeedTest() {
    const profile = speedProfiles[$("speed-profile").value] || speedProfiles.t1;
    const runId = ++speedRunId;
    const button = $("speed-run");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduceMotion ? 500 : 5000;
    const start = performance.now();
    button.disabled = true;
    button.dataset.running = "true";
    button.textContent = "Running replay…";
    $("speed-caption").textContent = profile.caption;
    $("speed-batch").textContent = String(profile.batch);

    function frame(now) {
      if (runId !== speedRunId) return;
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      $("speed-docs").textContent = formatNumber(profile.docs * eased, 3);
      $("speed-tokens").textContent = profile.tokens ? formatNumber(profile.tokens * eased, 2) : "—";
      $("speed-progress").style.width = `${progress * 100}%`;
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        button.disabled = false;
        button.dataset.running = "false";
        button.textContent = "Replay recorded result";
      }
    }
    requestAnimationFrame(frame);
  }

  async function init() {
    $("redact").addEventListener("click", redactLocally);
    $("copy").addEventListener("click", copyOutput);
    $("reset").addEventListener("click", () => loadExample($("example").value));
    $("example").addEventListener("change", event => loadExample(event.target.value));
    $("input").addEventListener("input", () => {
      if (state.current && $("input").value === state.current.text) {
        state.custom = false;
        state.spans = state.current.spans.map(span => ({ ...span }));
        $("mode-label").textContent = "Curated replay";
      } else {
        state.custom = true;
        $("mode-label").textContent = "Local structured preview";
      }
      render();
    });
    document.querySelectorAll("[data-component]").forEach(element => {
      const activate = () => selectComponent(element.dataset.component);
      element.addEventListener("click", activate);
      element.addEventListener("mouseenter", activate);
      element.addEventListener("focus", activate);
    });
    $("speed-test").addEventListener("click", () => {
      $("speed-panel").hidden = false;
      $("speed-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
      runSpeedTest();
    });
    $("speed-run").addEventListener("click", runSpeedTest);
    $("speed-profile").addEventListener("change", () => {
      const profile = speedProfiles[$("speed-profile").value] || speedProfiles.t1;
      $("speed-caption").textContent = profile.caption;
      $("speed-batch").textContent = String(profile.batch);
      $("speed-docs").textContent = "0";
      $("speed-tokens").textContent = "—";
      $("speed-progress").style.width = "0%";
    });

    try {
      const response = await fetch("assets/demo-examples.json");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      state.examples = await response.json();
      loadExample(state.examples[0]?.id);
    } catch (_) {
      $("mode-label").textContent = "Local structured preview";
      $("input").value = "Contact maria@example.com or call +49 170 1234567.";
      state.custom = true;
      redactLocally();
    }
  }

  init();
})();
