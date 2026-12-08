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

  const layers = {
    network: {
      kicker: "NETWORK BOUNDARY",
      title: "Inspection at the point of exposure.",
      copy: "Place the appliance where plaintext already exists lawfully: at an egress gateway, an application loopback, or a controlled network segment. The sensitive bytes do not need to make a round trip to an external detection service."
    },
    control: {
      kicker: "CONTROL PLANE",
      title: "Protocol and policy, not the detection workload.",
      copy: "The control subsystem handles request framing and configuration. The detection datapath is designed as fixed-function fabric, keeping the general-purpose attack surface separate from the sensitive-data path."
    },
    detection: {
      kicker: "DETECTION FABRIC",
      title: "Two engines, one local decision.",
      copy: "Deterministic structured detection and a compact quantized neural stage work together inside the appliance. Public material describes the architecture without exposing implementation details or design source."
    },
    evidence: {
      kicker: "ON-CHIP EVIDENCE",
      title: "Show what happened without keeping the source text.",
      copy: "The evidence concept records metadata and integrity information rather than building a raw-text archive. Audit scope and retention must be configured and verified as part of the complete deployment."
    }
  };

  function selectLayer(button) {
    document.querySelectorAll(".layer").forEach(item => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    const layer = layers[button.dataset.layer];
    if (!layer) return;
    document.querySelector(".detail-kicker").textContent = layer.kicker;
    $("layer-title").textContent = layer.title;
    $("layer-copy").textContent = layer.copy;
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
    document.querySelectorAll(".layer").forEach(button => {
      button.addEventListener("click", () => selectLayer(button));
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
