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
    pages: {
      docs: 302.58,
      tokens: 96824.4,
      reference: "recorded Tier-1 3 KB documents / second",
      caption: "Recorded 7 December 2026 · Tier-1 structured detection, 3 KB per document, four concurrent requests · 302.58 documents/s. Full mixed-tier processing of 3 KB documents was 10.38 documents/s. These are workload-specific results, not a universal A4-page speed."
    },
    mixed: {
      docs: 10.38,
      tokens: 3943.3,
      reference: "recorded mixed-tier 3 KB documents / second",
      caption: "Recorded 7 December 2026 · mixed Tier-1 + Tier-2 detection, 3 KB per document, four concurrent requests · 10.38 documents/s. Full-text neural processing is not equivalent to structured-only detection."
    },
    t1: {
      docs: 2251.467,
      tokens: null,
      reference: "recorded short Tier-1 texts / second",
      caption: "Recorded 7 December 2026 · short Tier-1 inputs · 16 documents per gateway request · 2,251.467 documents/s. Gateway fan-out is not native FPGA batch inference. Document sizes and workloads matter."
    },
    t2: {
      docs: 333.457,
      tokens: 3334.57,
      reference: "recorded 10-token Tier-2 texts / second",
      caption: "Recorded 7 December 2026 · 10-token Tier-2 inputs · 16 documents per gateway request · 333.457 documents/s and 3,334.57 tokens/s. Gateway fan-out is not native FPGA batch inference."
    }
  };

  let replayTimer = null;
  let replayElapsed = 0;
  let replayLastTick = 0;
  let pagePosition = 0;
  let pageRate = 302.58;
  let replayCount = 0;
  let sampledCount = 0;
  let sampleElapsed = 0;
  let pageDocuments = [];
  let renderedPage = -1;
  const replayDuration = 5000;

  function updateDocumentVisual(inspect = false) {
    const running = replayTimer !== null;
    const mode = inspect || pageRate <= 3 ? "readable" : pageRate < 30 ? "rushing" : "stream";
    const visual = $("document-visual");
    const pages = $("document-pages");
    const stream = $("throughput-stream");
    if (mode === "stream" && pages.contains(document.activeElement)) $("page-speed").focus();
    pages.hidden = mode === "stream";
    stream.hidden = mode !== "stream";
    visual.dataset.speedMode = mode;
    visual.classList.toggle("is-flowing", running && !inspect);
    const intensity = Math.min(1, Math.log10(Math.max(1, pageRate)) / Math.log10(3000));
    visual.style.setProperty("--flow-duration", `${(1.6 - intensity * 1.25).toFixed(2)}s`);
    visual.style.setProperty("--page-blur", `${Math.min(5, Math.max(0, Math.log2(Math.max(1, pageRate) / 3) * 1.4)).toFixed(1)}px`);
    $("stream-rate").textContent = $("speed-selected").textContent;
    $("document-visual-note").textContent = mode === "stream"
      ? `${running ? "High-speed flow" : "High-speed preview · press Play"}: individual pages are no longer readable. Pause or use Next page to inspect. Motion is illustrative, not one sheet per document.`
      : mode === "rushing"
        ? "Pages are rushing past · reduce the rate or pause to read."
        : "Inspection view · read both pages. Increase the rate and play to see the document flow.";
  }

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

  function renderDocument(force = false) {
    if (!pageDocuments.length) return;
    const index = Math.floor(pagePosition) % pageDocuments.length;
    if (!force && index === renderedPage) return;
    renderedPage = index;
    const doc = pageDocuments[index];
    const spans = engine.resolveOverlaps(doc.spans.filter(span => $("page-ner").checked || span.tier === 1));
    let input = "";
    let output = "";
    let cursor = 0;
    for (const span of spans) {
      const before = escapeHtml(doc.text.slice(cursor, span.start));
      input += before + `<mark data-tier="${span.tier}" title="${escapeHtml(span.label)}">${escapeHtml(doc.text.slice(span.start, span.end))}</mark>`;
      output += before + `<mark data-tier="${span.tier}" title="${escapeHtml(span.label)}">[${escapeHtml(span.label)}]</mark>`;
      cursor = span.end;
    }
    $("page-input").innerHTML = input + escapeHtml(doc.text.slice(cursor));
    $("page-output").innerHTML = output + escapeHtml(doc.text.slice(cursor));
    $("page-reference").textContent = doc.reference;
    $("page-entities").textContent = `${spans.length} entities masked · sample ${index + 1} / ${pageDocuments.length}`;
  }

  function stopReplay(message) {
    if (replayTimer !== null) clearInterval(replayTimer);
    replayTimer = null;
    $("speed-test").dataset.running = "false";
    $("speed-test").disabled = false;
    $("speed-test").textContent = replayElapsed > 0 && replayElapsed < replayDuration ? "Resume replay ▶" : "Replay again ▶";
    $("speed-stop").disabled = true;
    $("speed-panel").classList.remove("is-running");
    updateDocumentVisual(true);
    if (message) $("speed-status").textContent = message;
  }

  function setPageRate(rate) {
    pageRate = rate;
    $("page-speed").value = rate === 0 ? 0 : 1 + Math.log(rate) / Math.log(3000) * 999;
    const display = formatNumber(rate, rate % 1 ? (rate >= 1000 ? 3 : 2) : 0);
    $("page-speed-value").textContent = rate === 0 ? "Paused" : `${display} documents / second`;
    $("page-speed").setAttribute("aria-valuetext", rate === 0 ? "Paused" : `${display} documents per second`);
    $("speed-selected").textContent = display;
    const reference = speedProfiles[$("speed-profile").value].docs;
    $("page-sampling").textContent = rate > reference
      ? "Above this workload’s recorded result · illustrative simulation, not demonstrated capacity."
      : "The stream is illustrative; all simulated documents count. Pause to inspect.";
    updateDocumentVisual();
  }

  function resetReplay() {
    replayElapsed = 0;
    replayCount = 0;
    sampledCount = 0;
    sampleElapsed = 0;
    pagePosition = 0;
    stopReplay();
    const profile = speedProfiles[$("speed-profile").value];
    const isPageSized = ["pages", "mixed"].includes($("speed-profile").value);
    $("speed-docs").textContent = formatNumber(profile.docs, isPageSized ? 2 : 3);
    $("speed-reference-label").textContent = profile.reference;
    $("speed-rate-label").textContent = isPageSized ? "simulated page-sized documents / second" : "simulated short texts / second · not A4 pages";
    $("speed-count-label").textContent = isPageSized ? "simulated documents · accumulated during playback" : "simulated short texts · not A4 pages";
    $("speed-tokens").textContent = profile.tokens ? formatNumber(profile.tokens, 2) : "—";
    $("speed-processed").textContent = "0";
    $("speed-progress").value = 0;
    $("speed-elapsed").textContent = "0.0 / 5.0 s";
    $("speed-caption").textContent = profile.caption + " Example page redactions are curated. The selected rate drives this simulation only; the recorded reference stays fixed. Not a live benchmark.";
    $("speed-test").textContent = "Play recorded replay ▶";
    $("speed-status").textContent = "Ready · playback starts at the selected workload’s recorded rate. Slow down to inspect, or increase the simulation rate.";
    setPageRate(profile.docs);
    renderDocument(true);
  }

  function updateReplay() {
    const now = performance.now();
    const delta = Math.min(Math.max(0, now - replayLastTick), replayDuration - replayElapsed);
    replayLastTick = now;
    replayElapsed += delta;
    replayCount += delta / 1000 * pageRate;
    sampleElapsed += delta;
    const count = Math.floor(replayCount + 1e-8);
    const minSampleInterval = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 500 : 100;
    if (count > sampledCount && sampleElapsed >= minSampleInterval) {
      sampledCount = count;
      sampleElapsed = 0;
      pagePosition += 1;
      if ($("document-visual").dataset.speedMode !== "stream") renderDocument();
    }
    $("speed-processed").textContent = formatNumber(count, 0);
    $("speed-progress").value = replayElapsed / replayDuration * 100;
    $("speed-elapsed").textContent = `${(replayElapsed / 1000).toFixed(1)} / 5.0 s`;
    if (replayElapsed === replayDuration) {
      stopReplay("Replay complete · count follows the selected simulation rate. The reference result above remains recorded, not live.");
      renderDocument();
    }
  }

  function pauseReplay(message) {
    if (replayTimer !== null) updateReplay();
    stopReplay(message);
    renderDocument();
  }

  function changePageRate() {
    if (replayTimer !== null) updateReplay();
    const position = Number($("page-speed").value);
    if (replayElapsed >= replayDuration) resetReplay();
    setPageRate(position === 0 ? 0 : Number(Math.pow(3000, (position - 1) / 999).toPrecision(3)));
    if (pageRate === 0) pauseReplay("Paused at 0 · choose a rate, then resume. Next page lets you inspect another sample without adding to the count.");
    else if (replayTimer === null) $("speed-status").textContent = "Simulation rate set · play or resume. The recorded reference remains unchanged.";
  }

  function runSpeedTest() {
    if (pageRate === 0) {
      $("speed-status").textContent = "Choose a visual playback speed above 0 to play. Next page works while paused.";
      return;
    }
    if (replayElapsed >= replayDuration) {
      const selectedRate = pageRate;
      resetReplay();
      setPageRate(selectedRate);
    }
    replayLastTick = performance.now();
    $("speed-test").dataset.running = "true";
    $("speed-test").disabled = true;
    $("speed-test").textContent = "Playing…";
    $("speed-stop").disabled = false;
    $("speed-panel").classList.add("is-running");
    $("speed-status").textContent = "Playing · turn up the rate to turn readable pages into a rushing document stream. Counts follow the selected rate.";
    replayTimer = setInterval(updateReplay, 60);
    updateDocumentVisual();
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
    $("speed-stop").addEventListener("click", () => pauseReplay("Paused · read both pages, step forward, or resume the replay."));
    $("page-speed").addEventListener("input", changePageRate);
    $("page-recorded-rate").addEventListener("click", () => {
      if (replayTimer !== null) updateReplay();
      if (replayElapsed >= replayDuration) resetReplay();
      setPageRate(speedProfiles[$("speed-profile").value].docs);
    });
    $("page-next").addEventListener("click", () => {
      pauseReplay("Inspection paused · original and redacted sample shown. Resume to return to the selected speed.");
      pagePosition = Math.floor(pagePosition) + 1;
      renderDocument();
    });
    $("page-ner").addEventListener("change", () => renderDocument(true));
    $("speed-profile").addEventListener("change", resetReplay);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && replayTimer !== null) updateReplay(); });
    window.addEventListener("pagehide", () => pauseReplay());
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
    try {
      const response = await fetch("assets/document-examples.json");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      pageDocuments = await response.json();
      renderDocument(true);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) $("speed-status").textContent += " Reduced motion: pages change without animation.";
    } catch (_) {
      $("page-input").textContent = "Document examples could not load. The local text preview above remains available.";
      $("page-output").textContent = "Reload to retry the page demonstration.";
      $("page-entities").textContent = "Page examples unavailable";
    }
  }

  init();
})();
