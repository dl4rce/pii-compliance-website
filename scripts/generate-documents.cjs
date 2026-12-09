const fs = require('node:fs');
const path = require('node:path');

const people = ['Anna Weber', 'Maria Garcia', 'John Smith', 'Alex Morgan', 'Sofia Müller', 'Liam Patel', 'Nora Jensen', 'Elias Fischer', 'Amira Khan', 'Lucas Rossi', 'Clara Martin', 'Daniel Novak', 'Maya Chen', 'Felix Braun', 'Lea Schneider', 'Omar Haddad', 'Emma Wilson', 'Noah Laurent', 'Mila Becker', 'Theo Anders'];
const organisations = ['Northstar Example Ltd', 'Example Works', 'Demo Harbour Studio', 'Sample Cedar Services', 'Fictional Maple Group', 'Example Orchard Labs', 'Demo Horizon Office', 'Sample Linden Company', 'Example River Cooperative', 'Demo Atlas Services'];
const cities = ['Berlin', 'London', 'Hamburg', 'Dublin', 'Munich', 'Vienna', 'Paris', 'Cologne', 'Amsterdam', 'Bristol'];
const ibanExamples = ['DE89 3704 0044 0532 0130 00', 'GB82 WEST 1234 5698 7654 32'];
const cardExamples = ['4111 1111 1111 1111', '5555 5555 5555 4444'];
const mark = (label, text) => `{{${label}:${['PER', 'ORG', 'LOC'].includes(label) ? 2 : 1}|${text}}}`;

// Original fictional templates, not documents from customers or live model results.
const families = [
  {
    id: 'invoice', title: 'Payment operations', reference: 'Invoice',
    cases: ['A reporting-workspace review and documentation handover were accepted during the monthly service meeting.', 'A customer-portal accessibility review is complete; layout recommendations are scheduled for the next release.', 'A document-archive migration was checked against the agreed retention checklist and handed to the operations team.', 'A booking-system configuration review is complete, including calendar settings and the support handover.', 'A supplier-register cleanup was accepted after duplicate entries and ownership assignments were checked.'],
    content: d => `SERVICE SUMMARY\nReview and preparation                 EUR ${d.amount}\nDocumentation and handover             Included\nPayment terms                          Net 30 days\n\nWORK COMPLETED\n${d.scenario}\n\nPAYMENT INSTRUCTIONS\nAccount holder: ${d.person}\nIBAN: ${d.iban}\nCard on file: ${d.card}\nPayment questions: ${d.teamEmail}`,
    next: 'Quote the invoice reference in the internal account system. Confirm receipt through the approved customer channel; this sample must not trigger a payment.'
  },
  {
    id: 'clinical', title: 'Clinical handoff', reference: 'Care summary',
    cases: ['A scheduled follow-up needs an administrative handoff before the next team check-in.', 'A home-support appointment has been rescheduled; the coordinator is confirming the preferred contact route.', 'A routine records-transfer request awaits confirmation of the receiving team’s access permissions.', 'Transport for an appointment is being arranged through the approved coordination channel.', 'An appointment reminder needs clearer formatting without sending identifiers outside the organisation.'],
    content: d => `PATIENT REFERENCE\nName: ${d.person}\nMedical record: ${d.mrn}\n\nHANDOFF SUMMARY\n${d.scenario}\n\nFOLLOW-UP PLAN\n1. Confirm the arrangement through the approved channel.\n2. Review existing notes within the authorised local system.\n3. Share only information required for this administrative task.\n4. Record acknowledgement after the receiving team responds.`,
    next: 'The coordinator will record completion after the next team check-in. This fictional document contains no clinical findings and is not medical advice.'
  },
  {
    id: 'support', title: 'Customer support', reference: 'Support case',
    cases: ['The customer reported a duplicate subscription charge and requested confirmation after the billing team checks it.', 'The customer needs a corrected billing contact on the renewal notice; the existing subscription remains unchanged.', 'A receipt was not delivered to the expected mailbox, and the team is reviewing notification settings.', 'A payment-method change awaits a routine account review before the next renewal.', 'The customer requested a consolidated statement covering the previous service period and support adjustment.'],
    content: d => `CUSTOMER REQUEST\n${d.scenario}\n\nACCOUNT CONTEXT\nCard used: ${d.card}\nRefund account: ${d.iban}\nAssigned agent: ${d.owner}\n\nAPPROVED ACTIONS\nCompare transaction references inside the local account system. If a change is confirmed, follow the established review process. Keep the issue, timeline and next steps in the external working copy, not the original account fields.`,
    next: 'A second agent may continue after the shift change. Record the outcome under the case reference and confirm it through the approved customer channel.'
  },
  {
    id: 'supplier', title: 'Supplier onboarding', reference: 'Supplier review',
    cases: ['The supplier will provide quarterly document-formatting support to the operations team.', 'The supplier is joining the approved list for office-equipment maintenance visits.', 'A translation project requires a supplier contact and a limited delivery window.', 'The team is registering a meeting-room equipment installation and handover.', 'A one-off stockroom inventory requires a supplier registration and reconciliation plan.'],
    content: d => `PROPOSED SERVICE\n${d.scenario}\n\nSUPPLIER CHECKLIST\nVerify the service description, commercial contact and agreed start date. Banking details are checked within the existing finance system, not through an external drafting service.\n\nSETTLEMENT DETAILS\nAccount contact: ${d.person}\nIBAN: ${d.iban}\nReview owner: ${d.owner}`,
    next: 'Prepare a redacted service brief with delivery scope and acceptance criteria. Confirm internal approval before granting access to a shared workspace.'
  },
  {
    id: 'travel', title: 'Travel coordination', reference: 'Travel itinerary',
    cases: ['A two-day workshop requires morning arrival, one overnight stay and an afternoon return.', 'A customer handover meeting moved to a later date, requiring a coordinated itinerary change.', 'A training visit includes a rail connection and shared meeting-room reservation.', 'A project review at a regional office requires a same-day return journey.', 'A supplier visit combines a site induction, equipment demonstration and evening return.'],
    content: d => `JOURNEY BRIEF\n${d.scenario}\nReservation reference: ${d.booking}\n\nBOOKING NOTES\nConfirm availability through the approved booking system. Include arrival guidance, meeting times and the agreed return arrangement. No changes are final until the traveller receives confirmation.\n\nPAYMENT AND CONTACT\nCard on file: ${d.card}\nTravel coordinator: ${d.owner}`,
    next: 'The external checklist needs the practical schedule, not the traveller identity, reservation code or payment details. Retain the original confirmation locally.'
  },
  {
    id: 'delivery', title: 'Logistics', reference: 'Delivery note',
    cases: ['Three labelled archive cartons are ready for transfer to the receiving office.', 'A meeting-room display and mounting kit require a booked delivery slot.', 'A replacement office printer arrives with a collection label for the previous unit.', 'Five sealed training-material boxes need to arrive before the first workshop.', 'Loan equipment is returning to the central inventory desk after a project review.'],
    content: d => `SHIPMENT SUMMARY\n${d.scenario}\nConsignment reference: ${d.booking}\n\nRECEIVING CHECKLIST\nConfirm the delivery slot in the local logistics system. Check the package count before accepting the shipment. Record any visible packaging issues in the delivery record. The inventory owner will reconcile the final list after arrival.\n\nCOORDINATION\nResponsible owner: ${d.owner}\nReceiving mailbox: ${d.teamEmail}`,
    next: 'General handling instructions do not require the recipient identity or precise destination. Never include an unredacted delivery label in a shared presentation.'
  },
  {
    id: 'insurance', title: 'Insurance administration', reference: 'Policy enquiry',
    cases: ['The policyholder requested a corrected correspondence address on the next renewal notice.', 'The policyholder needs the current administrative schedule for their local records.', 'A contact person is changing and the team must confirm the communication channel.', 'A renewal reminder requires clarification of the document-delivery preference.', 'The policyholder is asking whether an administrative form has been received.'],
    content: d => `POLICY ENQUIRY\nPolicy reference: ${d.policy}\n${d.scenario}\n\nADMINISTRATIVE REVIEW\nCompare the request with the record held in the local policy system. No coverage decision or contractual amendment is made by this demonstration. Changes require the normal verification and approval process.\n\nRESPONSIBLE CONTACT\nCase owner: ${d.owner}\nAdministration mailbox: ${d.teamEmail}`,
    next: 'Draft a clear response using only the enquiry summary and next steps. Keep the policy number and original contact fields inside the authorised workspace.'
  },
  {
    id: 'service', title: 'Field service', reference: 'Service visit',
    cases: ['A meeting-room display needs a scheduled configuration check and brief user handover.', 'The office reception terminal requires maintenance outside busy hours.', 'A shared printer is moving to a new room and needs a connectivity check.', 'A training-room equipment cabinet requires an inventory review and updated cable labels.', 'A temporary project workspace needs an equipment collection and inspection.'],
    content: d => `WORK ORDER\n${d.scenario}\nService owner: ${d.owner}\n\nBEFORE THE VISIT\nConfirm the access window and required equipment list. The visiting team reports to the designated reception point rather than using an informal entrance arrangement.\n\nCOMPLETION CRITERIA\nRecord the checks performed, list follow-up items and obtain acknowledgement. Keep account-specific settings in the authorised worksheet.`,
    next: 'Only the general work description and completion checklist are needed for a follow-up message. The original worksheet stays in the local support system.'
  },
  {
    id: 'purchase', title: 'Procurement', reference: 'Purchase request',
    cases: ['Replacement headsets are requested for a shared customer-service desk.', 'A training programme needs printed workbooks and reusable meeting-room supplies.', 'The project office is replacing two monitors and documenting the equipment handover.', 'Facilities needs storage shelves for the shared archive room.', 'A customer workshop requires rental display equipment and a short installation slot.'],
    content: d => `BUSINESS NEED\n${d.scenario}\nBudget requested: EUR ${d.amount}\n\nREVIEW CHECKLIST\nCheck the agreed requirements and delivery window. Compare quotations inside the procurement workspace before selecting a supplier.\n\nAPPROVAL ROUTE\nBudget owner: ${d.owner}\nTeam mailbox: ${d.teamEmail}\nSupplier settlement reference: ${d.iban}`,
    next: 'Prepare a redacted specification for a quotation. Keep requirements and acceptance criteria; remove requester details and account information not needed by the supplier.'
  },
  {
    id: 'education', title: 'Education administration', reference: 'Student enquiry',
    cases: ['The student needs confirmation that an administrative form arrived before the registration deadline.', 'A workshop registration moved to another session and the confirmation needs updating.', 'The student requested an enrolment letter for their own records.', 'A contact-address correction awaits review before the next course correspondence.', 'A participant wants administrative instructions in a clearer step-by-step format.'],
    content: d => `COURSE OFFICE REQUEST\nParticipant reference: ${d.student}\n${d.scenario}\n\nADMINISTRATIVE CHECKS\nCompare the request with the local enrolment record. Confirm relevant dates and identify whether another department must acknowledge the change.\n\nCOORDINATION\nResponsible adviser: ${d.owner}\nOffice mailbox: ${d.teamEmail}`,
    next: 'The redacted version retains the administrative task and next step. This fictional page contains no grades, financial decision or actual student record.'
  },
  {
    id: 'event', title: 'Event coordination', reference: 'Event registration',
    cases: ['A participant needs arrival instructions for a morning product workshop.', 'A guest changed session selection and needs updated meeting-room guidance.', 'The event desk is consolidating attendance confirmations for a partner roundtable.', 'A participant is checking the two-session training-day schedule.', 'The organiser is preparing a post-event administrative acknowledgement.'],
    content: d => `EVENT ARRANGEMENT\nRegistration reference: ${d.booking}\n${d.scenario}\n\nORGANISER CHECKLIST\nConfirm the session in the local registration system. Send arrival guidance through the approved channel, and keep the attendee contact list within the authorised event workspace.\n\nEVENT CONTACT\nCoordinator: ${d.owner}\nQuestions: ${d.teamEmail}`,
    next: 'Format the general schedule without attendee identities or registration codes. Shared reports should describe aggregate attendance, not copy the participant register.'
  },
  {
    id: 'privacy', title: 'Privacy operations', reference: 'Data request',
    cases: ['The requester wants their account contact information in an accessible format.', 'The requester asks the team to review an outdated correspondence address.', 'An account holder wants confirmation of the recorded contact preference.', 'The requester asks how to submit an administrative correction through the approved channel.', 'An account holder needs next steps for obtaining existing support correspondence.'],
    content: d => `REQUEST SUMMARY\nAccount reference: ${d.account}\n${d.scenario}\n\nLOCAL REVIEW\nRecord the request in the authorised workflow and apply the existing identity-verification process. No disclosure decision is made by this sample. Dates and ownership must be checked by the responsible organisation.\n\nASSIGNED OWNER\n${d.owner}\nTeam mailbox: ${d.teamEmail}`,
    next: 'Draft the acknowledgement from the request category and next steps only. Do not copy the identity fields or underlying account contents into an external prompt.'
  },
  {
    id: 'membership', title: 'Membership administration', reference: 'Membership update',
    cases: ['A member is changing a newsletter contact preference before the next mailing.', 'The desk is preparing a renewal acknowledgement after an account review.', 'A member needs a corrected correspondence address on the next letter.', 'A team contact is being replaced in the organisation’s local register.', 'A member requested a summary of outstanding administrative actions.'],
    content: d => `MEMBERSHIP UPDATE\nMember reference: ${d.account}\n${d.scenario}\n\nREVIEW PROCESS\nCompare the requested change with the current local record. Contact preferences and renewal details are updated only through the established approval process.\n\nRESPONSIBLE CONTACT\nAdministrator: ${d.owner}\nOffice mailbox: ${d.teamEmail}`,
    next: 'A concise acknowledgement does not need the membership reference or direct contacts. The member register must not be attached to a general-purpose writing request.'
  },
  {
    id: 'rental', title: 'Equipment rental', reference: 'Rental handover',
    cases: ['A portable display kit is loaned for a two-day internal workshop.', 'A meeting-room camera set is due for collection after a partner event.', 'A project team is returning a shared equipment case to the central desk.', 'A presentation kit needs a handover before delivery to a regional office.', 'The rental desk is extending a short booking by one approved working day.'],
    content: d => `RENTAL ARRANGEMENT\nBooking reference: ${d.booking}\n${d.scenario}\n\nHANDOVER CHECKLIST\nConfirm equipment count and return window. Check accessories against the inventory list before acknowledging handover in the local booking system.\n\nACCOUNT AND CONTACT\nCard reference: ${d.card}\nDesk owner: ${d.owner}\nQuestions: ${d.teamEmail}`,
    next: 'Rewrite practical return instructions without hirer identity, booking code or payment details. This sample is not an actual rental agreement.'
  },
  {
    id: 'research', title: 'Research administration', reference: 'Participant scheduling',
    cases: ['A volunteer selected a time for a non-clinical usability interview.', 'The team needs to confirm a new appointment for a product-feedback session.', 'A participant requested arrival instructions for an accessibility workshop.', 'The coordinator is checking attendance for a remote navigation study.', 'A volunteer needs acknowledgement after completing a feedback appointment.'],
    content: d => `SCHEDULING NOTE\nParticipant reference: ${d.student}\n${d.scenario}\n\nCOORDINATION CHECKLIST\nConfirm the appointment through the approved participant channel. No interview response, assessment or study finding is included in this administrative copy.\n\nRESPONSIBLE TEAM\nCoordinator: ${d.owner}\nMailbox: ${d.teamEmail}`,
    next: 'Format the schedule without identities or local reference numbers. The original contact record remains in the authorised scheduling workspace.'
  },
  {
    id: 'handover', title: 'Partner handover', reference: 'Project handover',
    cases: ['A reporting workspace is transferring from implementation to routine support.', 'A customer-portal documentation package is ready for partner acceptance.', 'An internal document archive completed its pilot phase and needs an ownership handover.', 'A booking-system configuration is moving to the regional operations desk.', 'A supplier-register review is complete and the next maintenance checklist is being prepared.'],
    content: d => `DELIVERY SUMMARY\nLocal account reference: ${d.account}\n${d.scenario}\n\nACCEPTANCE CHECKLIST\nConfirm the agreed documents are present, ownership is recorded and outstanding tasks have internal owners. Account-specific access information remains in the authorised workspace.\n\nRESPONSIBLE OWNER\n${d.owner}\nCoordination mailbox: ${d.teamEmail}`,
    next: 'A status update needs delivery scope and next steps, not contact identities. Keep the source contact record within the organisation.'
  },
  {
    id: 'rechnung', title: 'Rechnungsbearbeitung', reference: 'Rechnung', language: 'de',
    cases: ['Die Überprüfung des Berichtsarbeitsplatzes ist abgeschlossen; die Unterlagen wurden intern übergeben.', 'Die vereinbarte Überarbeitung des Kundenportals wurde im Abnahmetermin bestätigt.', 'Die Projektgruppe hat das Dokumentenarchiv geprüft und offene Punkte im System erfasst.', 'Die Anpassung der Terminverwaltung ist abgeschlossen; die Betreuung übernimmt das zuständige Team.', 'Das Lieferantenverzeichnis wurde bereinigt und die nächste Prüfung wurde vorbereitet.'],
    content: d => `LEISTUNGSBESCHREIBUNG\n${d.scenario}\nRechnungsbetrag: EUR ${d.amount}\nZahlungsziel: 30 Tage\n\nZAHLUNGSANGABEN\nKontoinhaber: ${d.person}\nIBAN: ${d.iban}\nAnsprechperson: ${d.owner}\n\nINTERNER ABLAUF\nDie Buchhaltung prüft die Angaben im freigegebenen System und ordnet die Rechnung dem Projekt zu. Rückfragen werden über den bestehenden Kontaktkanal bearbeitet.`,
    next: 'Für eine externe Formulierungshilfe genügen Leistung und nächste Schritte. Die Originalbelege bleiben intern; diese Vorlage darf keine echte Zahlung auslösen.'
  },
  {
    id: 'reisekosten', title: 'Reisekosten', reference: 'Reisekostenprüfung', language: 'de',
    cases: ['Die freigegebenen Fahrtkosten eines Workshops sollen dem Projekt zugeordnet werden.', 'Eine verschobene Schulung erfordert die Prüfung bereits eingereichter Buchungsunterlagen.', 'Für einen Kundentermin liegt eine Übersicht der vereinbarten Reisekosten vor.', 'Nach einem Standortbesuch werden die Belege im internen System vervollständigt.', 'Die Projektleitung benötigt eine administrative Übersicht für die Kostenabstimmung.'],
    content: d => `ANLASS DER PRÜFUNG\n${d.scenario}\nPrüfbetrag: EUR ${d.amount}\nBuchungsreferenz: ${d.booking}\n\nERSTATTUNGSANGABEN\nKontoinhaber: ${d.person}\nIBAN: ${d.iban}\nZuständige Person: ${d.owner}\n\nPRÜFSCHRITTE\nDie Angaben werden mit der bestehenden Freigabe abgeglichen. Originalbelege werden ausschließlich im autorisierten System geprüft; offene Rückfragen werden dort erfasst.`,
    next: 'Eine externe Schreibhilfe benötigt weder Buchungsreferenz noch Kontoverbindung. Der Kontakt für organisatorische Rückfragen lautet ' + '{{TEAM_EMAIL}}' + '.'
  },
  {
    id: 'personal', title: 'Personalverwaltung', reference: 'Einarbeitungsplan', language: 'de',
    cases: ['Für die neue Teamzugehörigkeit wird ein Einarbeitungsplan für die erste Woche abgestimmt.', 'Ein interner Wechsel wird mit der Übergabe von Aufgaben und Arbeitsmitteln vorbereitet.', 'Die Verwaltung koordiniert eine Schulung für das interne Dokumentensystem.', 'Für ein befristetes Projekt werden Ansprechpartner und Übergaben festgelegt.', 'Nach einem Standortwechsel wird die Übersicht der Arbeitsmittel aktualisiert.'],
    content: d => `ORGANISATORISCHER ANLASS\nPersonalreferenz: ${d.employee}\n${d.scenario}\n\nABLAUF\nDie interne Koordination prüft die Termine und stellt allgemeine Unterlagen bereit. Zugänge und personenbezogene Originalunterlagen verbleiben im vorgesehenen Verwaltungssystem.\n\nANSPRECHPERSON\n${d.owner}\nTeamkontakt: ${d.teamEmail}`,
    next: 'Für die Formulierungshilfe genügen allgemeine Aufgaben und nächste Schritte. Die Vorlage enthält keine Leistungsbeurteilung oder arbeitsrechtliche Entscheidung.'
  },
  {
    id: 'lieferavis', title: 'Lieferkoordination', reference: 'Lieferavis', language: 'de',
    cases: ['Archivkartons sollen im vereinbarten Zeitfenster an die zuständige Stelle übergeben werden.', 'Präsentationsmaterial für einen Schulungstermin wird an den Standort geliefert.', 'Ein Ersatzgerät wird zusammen mit der Rücknahme des bisherigen Arbeitsmittels koordiniert.', 'Die Projektgruppe kündigt die Rückgabe ausgeliehener Besprechungstechnik an.', 'Eine Bestandsaufnahme erfordert die abgestimmte Übergabe versiegelter Materialkisten.'],
    content: d => `LIEFERUMFANG\nSendungsreferenz: ${d.booking}\n${d.scenario}\n\nANNAHME UND PRÜFUNG\nDie empfangende Stelle bestätigt das Zeitfenster im internen System. Bei der Übergabe werden Anzahl und Zustand der Verpackungen geprüft. Weitere Maßnahmen werden unter der bestehenden Referenz dokumentiert.\n\nVERANTWORTUNG\nKoordination: ${d.owner}\nRückfragen: ${d.teamEmail}`,
    next: 'Allgemeine Hinweise können ohne Namen und genaue Anschrift formuliert werden. Diese Vorlage ist kein tatsächlicher Versandauftrag.'
  }
];

function compile(annotated) {
  const spans = [];
  let text = '';
  let cursor = 0;
  for (const match of annotated.matchAll(/\{\{([A-Z_]+):([12])\|([^}]+)\}\}/g)) {
    text += annotated.slice(cursor, match.index);
    const start = text.length;
    text += match[3];
    spans.push({ label: match[1], tier: Number(match[2]), start, end: text.length, text: match[3] });
    cursor = match.index + match[0].length;
  }
  text += annotated.slice(cursor);
  return { text, spans };
}

function buildDocuments() {
  const documents = [];
  for (let variant = 0; variant < 5; variant++) {
    families.forEach((family, type) => {
      const index = variant * families.length + type;
      const name = people[(type + variant * 3) % people.length];
      const owner = people[(type + variant * 3 + 3) % people.length];
      const serial = String(1001 + index);
      const emailName = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll(' ', '.');
      const ref = `DEMO-${serial}`;
      const d = {
        ref, scenario: family.cases[variant],
        person: mark('PER', name), owner: mark('PER', owner),
        org: mark('ORG', organisations[(type + variant) % organisations.length]),
        city: mark('LOC', cities[(type + variant * 2) % cities.length]),
        address: mark('LOC', `${10 + index} Example Lane, ${cities[(type + variant * 2) % cities.length]}`),
        email: mark('EMAIL', `${emailName}.${serial}@example.com`),
        teamEmail: mark('EMAIL', `${family.id}.${serial}@example.org`),
        phone: mark('PHONE', `+44 7700 900${String(index).padStart(3, '0')}`),
        iban: mark('IBAN', ibanExamples[index % ibanExamples.length]),
        card: mark('CREDIT_CARD', cardExamples[index % cardExamples.length]),
        mrn: mark('MRN', `MRN-DEMO-${serial}`),
        booking: mark('REFERENCE', `BOOK-DEMO-${serial}`),
        policy: mark('REFERENCE', `POL-DEMO-${serial}`),
        account: mark('REFERENCE', `ACC-DEMO-${serial}`),
        student: mark('REFERENCE', `PART-DEMO-${serial}`),
        employee: mark('REFERENCE', `EMP-DEMO-${serial}`),
        amount: (420 + index * 17 + variant * 40).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      };
      const german = family.language === 'de';
      const header = german
        ? `${family.reference.toUpperCase()} / ${ref}\nSynthetische Demonstration · Dezember 2026\n\nKONTAKT\n${d.person}\n${d.org}\nAnschrift: ${d.address}\nE-Mail: ${d.email}\nTelefon: ${d.phone}`
        : `${family.reference.toUpperCase()} / ${ref}\nFictional example · December 2026\n\nCONTACT RECORD\n${d.person}\n${d.org}\nAddress: ${d.address}\nEmail: ${d.email}\nTelephone: ${d.phone}`;
      const boundary = german
        ? 'DATENSPARSAME WEITERGABE\nDie bereinigte Arbeitsfassung bewahrt den organisatorischen Ablauf. Namen, genaue Anschrift, Referenzen und direkte Kontaktdaten werden vor einer externen Weitergabe ersetzt. Die Originaldaten bleiben im autorisierten lokalen System.'
        : 'INFORMATION BOUNDARY\nThe redacted working copy preserves the task and next steps. Names, precise addresses, local references and direct contact details are replaced before external sharing. Original records remain in the authorised local system.';
      const footer = german
        ? 'DEMO: Alle Identitäten und Vorgänge sind erfunden. Keine echte Zahlung, Buchung oder Anweisung. Nur kuratierte Darstellung im Browser.'
        : 'DEMO: All identities and events are fictional. No real payment, booking or instruction. Curated browser presentation only.';
      const next = family.next.replace('{{TEAM_EMAIL}}', d.teamEmail);
      const annotated = `${header}\n\n${family.content(d)}\n\n${boundary}\n\n${german ? 'NÄCHSTE SCHRITTE' : 'NEXT STEPS'}\n${next}\n\n${footer}`;
      documents.push({ id: `${family.id}-${variant + 1}`, category: family.id, title: family.title, reference: `${family.reference} / ${ref}`, language: german ? 'de' : 'en', ...compile(annotated) });
    });
  }
  return documents;
}

if (require.main === module) {
  const documents = buildDocuments();
  fs.writeFileSync(path.join(__dirname, '../assets/document-examples.json'), JSON.stringify(documents, null, 2) + '\n');
  console.log(`Generated ${documents.length} fictional page examples.`);
}

module.exports = { buildDocuments };
