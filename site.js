(() => {
  "use strict";

  const engine = window.PIIDemo;

  const state = {
    examples: [],
    current: null,
    spans: [],
    enabled: new Set(),
    custom: false,
    text: ""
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

  function applyMask(text) {
    return engine.redact(text, filteredSpans());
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
        button.classList.toggle("on", state.enabled.has(label));
        button.setAttribute("aria-pressed", String(state.enabled.has(label)));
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
    state.text = example.text;
    state.custom = false;
    state.spans = example.spans.map(span => ({ ...span }));
    state.enabled = new Set(state.spans.map(span => span.label));
    $("input").value = example.text;
    $("mode-label").textContent = "Curated replay";
    $("input-hint").textContent = "Curated example · includes names and structured identifiers.";
    renderFilters();
    render();
  }

  function syncInput() {
    const text = $("input").value;
    if (text === state.text) {
      render();
      return;
    }
    state.text = text;
    state.custom = !state.current || text !== state.current.text;
    state.spans = state.custom ? engine.detect(text) : state.current.spans.map(span => ({ ...span }));
    state.enabled = new Set(state.spans.map(span => span.label));
    $("mode-label").textContent = state.custom ? "Local pattern preview" : "Curated replay";
    $("input-hint").textContent = state.custom
      ? "Limited local preview: email, phone, SSN, valid card / IBAN and IPv4. Names are not inferred."
      : "Curated example · includes names and structured identifiers.";
    renderFilters();
    render();
  }

  function redactLocally() {
    syncInput();
    $("stats").textContent += " · refreshed locally";
  }

  async function copyOutput() {
    const output = applyMask($("input").value);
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
      copy: "The MPFS095T combines flash-configured FPGA logic, on-die SRAM and RISC-V control cores. The detection engines work in the FPGA fabric; the SRAM blocks live inside this package—not as a separate chip on the board."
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
      samples: [["Reference: 123-45-6789", "Reference: [SSN]"], ["Email: alex@example.com", "Email: [EMAIL]"], ["Call: +49 170 1234567", "Call: [PHONE]"]],
      caption: "Recorded 7 December 2026 · short Tier-1 inputs · 16 documents per gateway request · 2,251.467 documents/s. Gateway fan-out is not native FPGA batch inference. Document sizes and workloads matter."
    },
    t2: {
      docs: 333.457,
      tokens: 3334.57,
      samples: [["Maria Garcia visited Berlin.", "[PER] visited [LOC]."], ["John Smith joined Acme.", "[PER] joined [ORG]."]],
      caption: "Recorded 7 December 2026 · 10-token Tier-2 inputs · 16 documents per gateway request · 333.457 documents/s and 3,334.57 tokens/s. Gateway fan-out is not native FPGA batch inference."
    }
  };

  let replayTimer = null;
  let replayStart = 0;
  const replayDuration = 5000;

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

  function stopReplay(message) {
    if (replayTimer !== null) clearInterval(replayTimer);
    replayTimer = null;
    $("speed-test").dataset.running = "false";
    $("speed-test").disabled = false;
    $("speed-test").textContent = "Run DEMO again ▶";
    $("speed-stop").disabled = true;
    $("speed-panel").classList.remove("is-running");
    if (message) $("speed-status").textContent = message;
  }

  function resetReplay() {
    stopReplay();
    const profile = speedProfiles[$("speed-profile").value];
    $("speed-docs").textContent = formatNumber(profile.docs, 3);
    $("speed-tokens").textContent = profile.tokens ? formatNumber(profile.tokens, 2) : "—";
    $("speed-processed").textContent = "0";
    $("speed-progress").value = 0;
    $("speed-elapsed").textContent = "0.0 / 5.0 s";
    $("stream-input").textContent = profile.samples[0][0];
    $("stream-output").textContent = profile.samples[0][1];
    $("speed-caption").textContent = profile.caption + " This is a visual replay, not a live benchmark.";
    $("speed-test").textContent = "Run DEMO test ▶";
    $("speed-status").textContent = "Ready · select a workload, then run the DEMO test.";
  }

  function updateReplay() {
    const profile = speedProfiles[$("speed-profile").value];
    const elapsed = Math.min(replayDuration, performance.now() - replayStart);
    const sample = profile.samples[Math.floor(elapsed / 600) % profile.samples.length];
    $("speed-processed").textContent = formatNumber(Math.floor(profile.docs * elapsed / 1000), 0);
    $("speed-progress").value = elapsed / replayDuration * 100;
    $("speed-elapsed").textContent = `${(elapsed / 1000).toFixed(1)} / 5.0 s`;
    $("stream-input").textContent = sample[0];
    $("stream-output").textContent = sample[1];
    if (elapsed === replayDuration) stopReplay("Replay complete · the rates above are recorded results, not a live benchmark.");
  }

  function runSpeedTest() {
    resetReplay();
    replayStart = performance.now();
    $("speed-test").dataset.running = "true";
    $("speed-test").disabled = true;
    $("speed-test").textContent = "Running DEMO…";
    $("speed-stop").disabled = false;
    $("speed-panel").classList.add("is-running");
    $("speed-status").textContent = "Running · showing a recorded rate over five simulated seconds.";
    replayTimer = setInterval(updateReplay, 60);
    updateReplay();
  }

  async function init() {
    $("redact").addEventListener("click", redactLocally);
    $("copy").addEventListener("click", copyOutput);
    $("reset").addEventListener("click", () => loadExample($("example").value));
    $("example").addEventListener("change", event => loadExample(event.target.value));
    $("input").addEventListener("input", syncInput);
    document.querySelectorAll("[data-component]").forEach(element => {
      const activate = () => selectComponent(element.dataset.component);
      element.addEventListener("click", activate);
      element.addEventListener("mouseenter", activate);
      element.addEventListener("focus", activate);
    });
    $("speed-test").addEventListener("click", runSpeedTest);
    $("speed-stop").addEventListener("click", () => stopReplay("Replay stopped · run again or choose another workload."));
    $("speed-profile").addEventListener("change", resetReplay);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && replayTimer !== null) updateReplay(); });
    window.addEventListener("pagehide", () => stopReplay());
    resetReplay();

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
