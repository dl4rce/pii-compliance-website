const { chromium } = require('playwright-core');
const path = require('node:path');
const fs = require('node:fs');
const root = path.join(__dirname, '..');

const styles = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 11pt/1.48 Arial, sans-serif; color: #152f29; }
  section { width: 210mm; height: 296mm; padding: 17mm 19mm; display: flex; flex-direction: column; break-after: page; }
  section:last-child { break-after: auto; }
  header, footer { display: flex; justify-content: space-between; font: bold 9pt monospace; color: #17684d; letter-spacing: .06em; }
  header { padding-bottom: 5mm; border-bottom: 2px solid #17684d; }
  footer { margin-top: auto; border-top: 1px solid #bed3c9; padding-top: 5mm; }
  h1 { font-size: 30pt; letter-spacing: -.04em; line-height: 1.07; margin: 10mm 0 4mm; }
  h2 { font-size: 13pt; margin: 5mm 0 1mm; }
  p { margin: 0 0 2mm; }
  aside { padding: 6mm; margin: 5mm 0 2mm; background: #0e2921; color: white; border-radius: 3mm; }
  aside b { color: #85f1b6; font: bold 10pt monospace; }
  aside p { margin: 2mm 0; }
  a { color: inherit; }
  small { font-size: 9pt; color: #425f55; }
`;

async function build(page, lang) {
  const t = (en, de) => lang === 'de' ? de : en;
  const site = t('index.html', 'de.html');
  await page.setContent(fs.readFileSync(path.join(root, site), 'utf8').replace(/<script[^>]*><\/script>/g, ''));
  const cases = await page.locator('.use-cases a').evaluateAll(links => links.map(link => [link.querySelector('strong').innerText, link.querySelector('span').innerText]));
  const scenario = cases.map(([heading, copy]) => `<h2>${heading}</h2><p>${copy}</p>`).join('');
  const header = `<header><span>PII·FILTER</span><span>${t('PRODUCT BRIEF · PROTOTYPE', 'PRODUKTINFO · PROTOTYP')}</span></header>`;
  const footer = n => `<footer><a href="https://pii.4rce.com/${t('', 'de.html')}">pii.4rce.com</a><span>4rce.com Digital Technologies GmbH</span><span>0${n} / 02</span></footer>`;
  const checks = [
    [t('01 / Define the task', '01 / Aufgabe festlegen'), t('Choose one workflow. Agree which fields must be masked, which details must survive and what counts as a failed test. Use labelled fictional examples in each target language.', 'Einen Ablauf auswählen und festlegen, welche Angaben verschwinden und welche erhalten bleiben müssen. Vorab Abnahmekriterien definieren und fiktive Beispiele in jeder Zielsprache markieren.')],
    [t('02 / Measure misses and false alarms', '02 / Fehler je Datenart messen'), t('For each category, count correct matches, missed identifiers and false alarms. Report precision and recall separately. Check whether the remaining context can still identify someone.', 'Je Kategorie korrekte Treffer, übersehene Angaben und Fehlalarme zählen. Präzision und Trefferquote getrennt ausweisen. Prüfen, ob der verbleibende Kontext eine Identifizierung erlaubt.')],
    [t('03 / Compare under the same conditions', '03 / Unter gleichen Bedingungen vergleichen'), t('Run the appliance and a software baseline such as Presidio on the same inputs, entity classes and concurrency. Record versions, throughput, 95th-percentile latency and wall power at idle and under load.', 'Gerät und Software wie Presidio mit gleichen Eingaben, Datenarten und parallelen Anfragen testen. Versionen, Durchsatz, 95. Perzentil der Latenz und Leistungsaufnahme an der Steckdose im Leerlauf und unter Last erfassen.')],
    [t('04 / Test failure handling', '04 / Fehlerfälle testen'), t('Simulate a timeout, an unavailable device and an incomplete response. Confirm that the application stops forwarding and that logs contain no source text. Review exceptions before any production decision.', 'Zeitüberschreitungen, Geräteausfall und unvollständige Antworten simulieren. Prüfen, dass die Anwendung nichts weiterleitet und keine Originaltexte protokolliert. Vor dem Produktiveinsatz Ausnahmen bewerten.')]
  ];
  const contact = t('Request a pilot', 'Pilot anfragen');
  await page.setContent(`<!doctype html><html lang="${lang}"><head><title>PII·FILTER — ${t('Product brief', 'Produktinfo')}</title><style>${styles}</style></head><body>
    <section>${header}<h1>${t('Use AI. Keep personal data local.', 'KI nutzen. Private Daten lokal halten.')}</h1>
    <p>${t('PII·FILTER is a prototype hardware privacy gateway. Your application sends text to a local device, reviews the result and decides what may go to an external AI service. Detection does not require a cloud API.', 'PII·FILTER ist ein Hardware-Prototyp für lokalen Datenschutz. Ihre Anwendung sendet Text an das Gerät, prüft die Antwort und entscheidet, was an einen externen KI-Dienst gehen darf. Die Erkennung benötigt keine Cloud-API.')}</p>
    <aside><b>${t('FICTIONAL SUPPORT TICKET', 'FIKTIVE SUPPORTANFRAGE')}</b><p>${t('Anna Weber reports a duplicate charge. Reply to anna@example.org.', 'Anna Weber meldet eine doppelte Abbuchung. Antwort an anna@example.org.')}</p><b>↓ PII·FILTER</b><p>${t('[PER] reports a duplicate charge. Reply to [EMAIL].', '[PER] meldet eine doppelte Abbuchung. Antwort an [EMAIL].')}</p></aside>
    ${scenario}<h2>${t('Where it fits', 'Einsatzmöglichkeiten')}</h2><p>${t('Connect a local server by API, filter at a gateway or keep the entire workflow on-site. OEM integration can be evaluated against your platform requirements.', 'Per API am lokalen Server, am Netzwerkübergang oder vollständig im eigenen Netz. Eine OEM-Integration lässt sich anhand Ihrer Plattform prüfen.')}</p>
    <small>${t('Illustration only. Redaction can miss identifiers and is not a guarantee of anonymity or compliance.', 'Beispiel zur Veranschaulichung. Angaben können unerkannt bleiben. Keine Garantie für Anonymität oder Rechtskonformität.')}</small>${footer(1)}</section>
    <section>${header}<h1>${t('A pilot with measurable goals', 'Ein Pilot mit messbaren Zielen')}</h1>
    ${checks.map(([heading, copy]) => `<h2>${heading}</h2><p>${copy}</p>`).join('')}
    <aside><b>${t('BOARD TEST · 7 DEC 2026', 'BOARD-TEST · 7. DEZ. 2026')}</b><p>${t('About 300 documents/s on the PolarFire SoC Discovery Kit (105 × 84 mm, Gigabit Ethernet). Local detection of structured identifiers only, 3 KB per document, four concurrent requests. Not a test of name detection.', 'Rund 300 Dokumente/s auf dem PolarFire SoC Discovery Kit (105 × 84 mm, Gigabit Ethernet). Lokale Erkennung strukturierter Angaben, 3 KB pro Dokument, vier parallele Anfragen. Keine Messung der Namenserkennung.')}</p></aside>
    <h2>${contact} · <a href="mailto:info@4rce.com">info@4rce.com</a></h2><p>${t('Describe your workflow, languages and daily volume. Do not send customer records.', 'Nennen Sie Ablauf, Sprachen und Tagesvolumen. Bitte keine Kundendaten senden.')}</p>${footer(2)}</section></body></html>`);
  await page.emulateMedia({ media: 'print' });
  if (await page.locator('section').evaluateAll(sheets => sheets.some(s => s.scrollHeight > s.clientHeight || s.scrollWidth > s.clientWidth))) throw new Error(`Brief overflow: ${lang}`);
  await page.pdf({ path: path.join(root, `assets/pii-filter-${lang}.pdf`), preferCSSPageSize: true, printBackground: true, tagged: true });
}

(async () => {
  const browser = await chromium.launch(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : { channel: 'chrome' });
  try {
    const page = await browser.newPage();
    for (const lang of ['en', 'de']) await build(page, lang);
  } finally { await browser.close(); }
})();
