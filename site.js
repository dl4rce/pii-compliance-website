(() => {
  "use strict";

  const engine = window.PIIDemo;
  const german = document.documentElement.lang === "de";
  const t = (en, de) => german ? de : en;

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
    $("stats").textContent = german ? `${spans.length} Treffer · ${selectedLabels().length} aktive Kategorien` : `${spans.length} ${spans.length === 1 ? "entity" : "entities"} shown · ${selectedLabels().length} labels enabled`;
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
      empty.textContent = t("No enabled entities", "Keine aktiven Treffer");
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
    $("input").lang = $("output").lang = example.id.endsWith("-de") ? "de" : "en";
    $("mode-label").textContent = t("Curated replay", "Vorbereitetes Beispiel");
    $("input-hint").textContent = t("Curated example · includes names and structured identifiers.", "Vorbereitetes Beispiel mit Namen und strukturierten Angaben.");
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
    $("mode-label").textContent = state.custom ? t("Local pattern preview", "Lokale Mustersuche") : t("Curated replay", "Vorbereitetes Beispiel");
    $("input-hint").textContent = state.custom
      ? t("Limited local preview: email, phone, SSN, valid card / IBAN and IPv4. Names are not inferred.", "Lokale Vorschau für E-Mail, Telefon, US-Sozialversicherungsnummer, Karte, IBAN und IPv4. Namen werden nicht erkannt.")
      : t("Curated example · includes names and structured identifiers.", "Vorbereitetes Beispiel mit Namen und strukturierten Angaben.");
    renderFilters();
    render();
  }

  function redactLocally() {
    syncInput();
    $("stats").textContent += t(" · refreshed locally", " · lokal aktualisiert");
  }

  async function copyOutput() {
    const output = applyMask($("input").value);
    try {
      await navigator.clipboard.writeText(output);
      $("copy").textContent = t("Copied ✓", "Kopiert ✓");
      setTimeout(() => { $("copy").textContent = t("Copy", "Kopieren"); }, 1400);
    } catch (_) {
      $("copy").textContent = t("Select output manually", "Ausgabe manuell auswählen");
    }
  }

  const components = german ? {
    soc: { kicker: "01 · POLARFIRE SoC", title: "Das FPGA ist der Filter.", copy: "Der MPFS095T vereint FPGA-Logik, SRAM und RISC-V-Kerne. Die Erkennung erfolgt im FPGA. Der SRAM ist im Chip integriert." },
    ddr4: { kicker: "02 · ARBEITSSPEICHER", title: "Speicher für die Anwendung.", copy: "Die Platine enthält 1 GB DDR4 für Anwendungen und Steuerung. Die Erkennungslogik nutzt den Speicher im FPGA." },
    ethernet: { kicker: "03 · GIGABIT ETHERNET", title: "Hier kommt der Text an.", copy: "Der VSC8221 verbindet den RJ45-Anschluss mit dem Prozessorsystem. Die Daten werden auf dem Gerät geprüft, nicht über eine externe API." },
    clocks: { kicker: "04 · TAKTGEBER", title: "Zwei Referenztakte.", copy: "Das FPGA erhält 50 MHz, das Prozessorsystem 125 MHz als Referenz. Daraus allein lässt sich der Durchsatz nicht ableiten." },
    power: { kicker: "05 · STROM UND DEBUGGING", title: "Versorgung der Platine.", copy: "USB-C oder ein 5-V-Netzteil versorgen das Kit. Die Anschlusswerte sind keine Messung des tatsächlichen Verbrauchs." },
    storage: { kicker: "06 · MICROSD", title: "Wechselspeicher für die Entwicklung.", copy: "Auf der microSD-Karte können Software und Startdaten liegen. Sie ist vom Speicher der Erkennungslogik getrennt." },
    expansion: { kicker: "07 · ERWEITERUNG", title: "Entwicklungsplattform statt Seriengerät.", copy: "Das Kit bietet unter anderem einen Raspberry-Pi-Anschluss, mikroBUS, MIPI RX, Displayanschluss, LEDs und Taster." }
  } : {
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

  const recordedReference = { docs: 302.58 };

  let replayTimer = null;
  let replayElapsed = 0;
  let replayLastTick = 0;
  let pagePosition = 0;
  let pageRate = recordedReference.docs;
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
      ? german ? "Zum Lesen pausieren oder die nächste Seite aufrufen. Die Animation zeigt den Datenfluss symbolisch." : `${running ? "High-speed flow" : "High-speed preview · press Play"}: individual pages are no longer readable. Pause or use Next page to inspect. Motion is illustrative, not one sheet per document.`
      : mode === "rushing"
        ? t("Pages are rushing past · reduce the rate or pause to read.", "Zum Lesen Tempo reduzieren oder pausieren.")
        : t("Inspection view · read both pages. Increase the rate and play to see the document flow.", "Vergleichen Sie beide Seiten. Erhöhen Sie das Tempo und starten Sie die Demo.");
  }

  document.addEventListener("board-component", event => selectComponent(event.detail, false));

  function selectComponent(name, notifyViewer = true) {
    const component = components[name];
    if (!component) return;
    document.querySelectorAll("[data-component]").forEach(item => {
      const active = item.dataset.component === name;
      item.classList.toggle("active", active);
      if (item.classList.contains("layer") || item.classList.contains("board-marker")) item.setAttribute("aria-pressed", String(active));
    });
    document.querySelector(".detail-kicker").textContent = component.kicker;
    $("layer-title").textContent = component.title;
    $("layer-copy").textContent = component.copy;
    if (notifyViewer) document.dispatchEvent(new CustomEvent("board-select", { detail: name }));
  }

  function formatNumber(value, digits) {
    return value.toLocaleString(t("en-US", "de-DE"), {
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
    const spans = engine.resolveOverlaps(doc.spans);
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
    for (const id of ["page-input", "page-output", "page-reference"]) $(id).lang = doc.language;
    $("page-reference").textContent = doc.reference;
    $("page-entities").textContent = german ? `${spans.length} Angaben ersetzt · Beispiel ${index + 1} / ${pageDocuments.length}` : `${spans.length} entities masked · sample ${index + 1} / ${pageDocuments.length}`;
  }

  function stopReplay(message) {
    if (replayTimer !== null) clearInterval(replayTimer);
    replayTimer = null;
    $("speed-test").dataset.running = "false";
    $("speed-test").disabled = false;
    $("speed-test").textContent = replayElapsed > 0 && replayElapsed < replayDuration ? t("Resume replay ▶", "Fortsetzen ▶") : t("Replay again ▶", "Erneut starten ▶");
    $("speed-stop").disabled = true;
    $("speed-panel").classList.remove("is-running");
    updateDocumentVisual(true);
    if (message) $("speed-status").textContent = message;
  }

  function setPageRate(rate) {
    pageRate = rate;
    $("page-speed").value = rate === 0 ? 0 : 1 + Math.log(rate) / Math.log(3000) * 999;
    const display = formatNumber(rate, rate % 1 ? (rate >= 1000 ? 3 : 2) : 0);
    $("page-speed-value").textContent = rate === 0 ? t("Paused", "Pausiert") : `${display} ${t("documents / second", "Dokumente / Sekunde")}`;
    $("page-speed").setAttribute("aria-valuetext", rate === 0 ? t("Paused", "Pausiert") : `${display} ${t("documents per second", "Dokumente pro Sekunde")}`);
    $("speed-selected").textContent = display;
    const reference = recordedReference.docs;
    $("page-sampling").textContent = rate > reference
      ? t("Above the recorded reference · illustrative simulation, not demonstrated capacity.", "Über dem Messwert · Simulation, keine nachgewiesene Leistung.")
      : t("The stream is illustrative; all simulated documents count. Pause to inspect.", "Die Animation ist symbolisch. Der Zähler erfasst alle simulierten Dokumente.");
    updateDocumentVisual();
  }

  function resetReplay() {
    replayElapsed = 0;
    replayCount = 0;
    sampledCount = 0;
    sampleElapsed = 0;
    stopReplay();
    $("speed-docs").textContent = formatNumber(recordedReference.docs, 2);
    $("speed-reference-label").textContent = t("recorded reference · documents / second", "Messwert · Dokumente / Sekunde");
    $("speed-rate-label").textContent = t("simulated documents / second", "Simulation · Dokumente / Sekunde");
    $("speed-count-label").textContent = t("simulated documents · accumulated during playback", "Simulierte Dokumente insgesamt");
    $("speed-processed").textContent = "0";
    $("speed-progress").value = 0;
    $("speed-elapsed").textContent = t("0.0 / 5.0 s", "0,0 / 5,0 s");
    $("speed-test").textContent = t("Play demo ▶", "Demo starten ▶");
    $("speed-status").textContent = t("Ready · play the demo, or slow it down to inspect a page.", "Bereit · Demo starten oder zum Lesen das Tempo reduzieren.");
    setPageRate(recordedReference.docs);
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
    $("speed-elapsed").textContent = `${formatNumber(replayElapsed / 1000, 1)} / ${formatNumber(5, 1)} s`;
    if (replayElapsed === replayDuration) {
      stopReplay(t("Replay complete · count follows the selected simulation rate. The reference result above remains recorded, not live.", "Demo beendet · der Messwert bleibt unverändert."));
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
    if (pageRate === 0) pauseReplay(t("Paused at 0 · choose a rate, then resume. Next page lets you inspect another sample without adding to the count.", "Pausiert · Tempo wählen und fortsetzen oder die nächste Seite ansehen."));
    else if (replayTimer === null) $("speed-status").textContent = t("Simulation rate set · play or resume. The recorded reference remains unchanged.", "Tempo eingestellt. Der Messwert bleibt unverändert.");
  }

  function runSpeedTest() {
    if (pageRate === 0) {
      $("speed-status").textContent = t("Choose a visual playback speed above 0 to play. Next page works while paused.", "Zum Starten ein Tempo über 0 wählen.");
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
    $("speed-test").textContent = t("Playing…", "Läuft …");
    $("speed-stop").disabled = false;
    $("speed-panel").classList.add("is-running");
    $("speed-status").textContent = t("Playing · turn up the rate to turn readable pages into a rushing document stream. Counts follow the selected rate.", "Die Simulation läuft. Erhöhen Sie das Tempo, um den Datenstrom zu sehen.");
    replayTimer = setInterval(updateReplay, 60);
    updateDocumentVisual();
  }

  async function init() {
    $("redact").addEventListener("click", redactLocally);
    $("copy").addEventListener("click", copyOutput);
    $("reset").addEventListener("click", () => loadExample($("example").value));
    $("example").addEventListener("change", event => loadExample(event.target.value));
    $("input").addEventListener("input", syncInput);
    document.querySelectorAll("[data-example]").forEach(link => {
      link.addEventListener("click", () => {
        $("example").value = link.dataset.example;
        loadExample(link.dataset.example);
      });
    });
    document.querySelectorAll(".mobile-nav a").forEach(link => {
      link.addEventListener("click", () => { link.closest("details").open = false; });
    });
    document.querySelectorAll("[data-component]").forEach(element => {
      const activate = () => selectComponent(element.dataset.component);
      element.addEventListener("click", activate);
      element.addEventListener("mouseenter", activate);
      element.addEventListener("focus", activate);
    });
    $("speed-test").addEventListener("click", runSpeedTest);
    $("speed-stop").addEventListener("click", () => pauseReplay(t("Paused · read both pages, step forward, or resume the replay.", "Pausiert · Seiten vergleichen, weiterblättern oder fortsetzen.")));
    $("page-speed").addEventListener("input", changePageRate);
    $("page-recorded-rate").addEventListener("click", () => {
      if (replayTimer !== null) updateReplay();
      if (replayElapsed >= replayDuration) resetReplay();
      setPageRate(recordedReference.docs);
    });
    $("page-next").addEventListener("click", () => {
      pauseReplay(t("Inspection paused · original and redacted sample shown. Resume to return to the selected speed.", "Pausiert · Original und bereinigte Fassung im Vergleich."));
      pagePosition = Math.floor(pagePosition) + 1;
      renderDocument();
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && replayTimer !== null) updateReplay(); });
    window.addEventListener("pagehide", () => pauseReplay());
    resetReplay();

    try {
      const response = await fetch("assets/demo-examples.json?v=20261215-1");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      state.examples = await response.json();
      loadExample($("example").value);
    } catch (_) {
      $("mode-label").textContent = t("Local structured preview", "Lokale Mustersuche");
      $("input").value = "Contact maria@example.com or call +49 170 1234567.";
      state.custom = true;
      redactLocally();
    }
    try {
      const response = await fetch("assets/document-examples.json?v=20261209-5");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      pageDocuments = await response.json();
      if (german) pageDocuments.sort((a, b) => a.language.localeCompare(b.language));
      renderDocument(true);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) $("speed-status").textContent += t(" Reduced motion: pages change without animation.", " Reduzierte Bewegung: Seitenwechsel ohne Animation.");
    } catch (_) {
      $("page-input").textContent = t("Document examples could not load. The local text preview above remains available.", "Beispiele nicht verfügbar. Die lokale Vorschau bleibt nutzbar.");
      $("page-output").textContent = t("Reload to retry the page demonstration.", "Zum erneuten Versuch bitte neu laden.");
      $("page-entities").textContent = t("Page examples unavailable", "Beispiele nicht verfügbar");
    }
  }

  init();
})();
