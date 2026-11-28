const GLEIF_REVIEW_KEY = "yelsky.gleif.review.v1";
let gleifReviewSnapshot = null;

function identityEl(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function identityReviewRecords() {
  try {
    const rows = JSON.parse(localStorage.getItem(GLEIF_REVIEW_KEY) || "[]");
    return Array.isArray(rows) ? rows.filter((row) => row && typeof row === "object") : [];
  } catch {
    return [];
  }
}

function saveIdentityReviewRecords(rows) {
  localStorage.setItem(GLEIF_REVIEW_KEY, JSON.stringify(rows));
}

function identityLabel(row) {
  return row.ticker + " · " + row.name + " · CIK " + row.cik;
}

function populateIdentityIssuerSelect() {
  const select = document.getElementById("identity-issuer");
  select.replaceChildren(new Option("Select an issuer for comparison", ""));
  for (const row of [...report.rows].sort((a, b) =>
    (a.name + a.ticker).localeCompare(b.name + b.ticker),
  )) {
    const option = new Option(identityLabel(row), securityKey(row));
    select.append(option);
  }
  select.disabled = report.rows.length === 0;
}

function validateIdentitySnapshot(value) {
  if (!value || value.source !== "GLEIF" || !Array.isArray(value.candidates) ||
      value.candidates.length > 100 || typeof value.retrieved_at !== "string")
    throw Error("This is not a valid bounded GLEIF candidate snapshot.");
  const seen = new Set();
  for (const candidate of value.candidates) {
    if (!candidate || !/^[a-f0-9]{64}$/.test(candidate.candidate_id || "") ||
        !/^[A-Z0-9]{20}$/.test(candidate.lei || "") ||
        typeof candidate.legal_name !== "string" || !candidate.legal_name.trim() ||
        typeof candidate.query !== "string" || typeof candidate.retrieved_at !== "string")
      throw Error("A candidate is missing a valid ID, LEI, legal name, query, or timestamp.");
    if (seen.has(candidate.candidate_id)) throw Error("Duplicate candidate IDs are not allowed.");
    seen.add(candidate.candidate_id);
  }
  return value;
}

function selectedIdentityCandidate() {
  const id = document.getElementById("identity-candidate").value;
  return gleifReviewSnapshot?.candidates.find((item) => item.candidate_id === id) || null;
}

function selectedIdentityIssuer() {
  const key = document.getElementById("identity-issuer").value;
  return report.rows.find((row) => securityKey(row) === key) || null;
}

function appendIdentityEvidence(candidate, issuer) {
  const host = document.getElementById("identity-evidence");
  host.replaceChildren();
  const decision = document.getElementById("identity-decision");
  decision.hidden = !(candidate && issuer);
  document.getElementById("identity-confirm").disabled = true;
  document.getElementById("identity-reject").disabled = true;
  if (!candidate || !issuer) return;

  const existing = identityReviewRecords().find((item) => item.candidate_id === candidate.candidate_id);
  const comparison = identityEl("article", null, "identity-comparison health-card");
  comparison.append(identityEl("h3", "GLEIF legal entity"),
    identityEl("p", candidate.legal_name, "identity-name"),
    identityEl("p", "LEI " + candidate.lei),
    identityEl("p", "Jurisdiction " + (candidate.jurisdiction || "Not supplied")),
    identityEl("p", "Entity status " + (candidate.entity_status || "Not supplied")),
    identityEl("p", "Registration status " + (candidate.registration_status || "Not supplied")),
    identityEl("p", "Search query: “" + candidate.query + "” · retrieved " + candidate.retrieved_at));
  const issuerCard = identityEl("article", null, "identity-comparison health-card");
  issuerCard.append(identityEl("h3", "YELSKY SEC issuer"),
    identityEl("p", issuer.name, "identity-name"),
    identityEl("p", issuer.ticker + " · " + issuer.exchange),
    identityEl("p", "CIK " + issuer.cik),
    identityEl("p", "Name resemblance is shown for review only; it is not identity evidence."));
  const filing = issuer.quarterly_filing || {};
  const evidence = identityEl("section", null, "identity-filing");
  evidence.append(identityEl("h3", "Available SEC filing evidence"));
  if (filing.status === "available" && typeof filing.source_url === "string" && filing.source_url.startsWith("https://www.sec.gov/")) {
    const link = identityEl("a", "Open " + filing.form + " filed " + filing.filed);
    link.href = filing.source_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    evidence.append(link,
      identityEl("p", "Accession " + filing.accession + " · period ended " + (filing.period_end || "not reported")),
      identityEl("p", filing.scope || "Filing facts are a partial extract, not the complete registration record."));
  } else {
    const link = identityEl("a", "Open SEC submissions for CIK " + issuer.cik);
    link.href = "https://www.sec.gov/edgar/browse/?CIK=" + encodeURIComponent(issuer.cik);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    evidence.append(identityEl("p", "No indexed quarterly filing is available in this snapshot."), link);
  }
  host.append(comparison, issuerCard, evidence,
    identityEl("p", "A GLEIF LEI belongs to a legal entity. A listed issuer or filing registrant can be a parent or subsidiary. Confirm only when the filing or official registration evidence supports this exact entity relationship.", "val-note"));

  const reviewer = document.getElementById("identity-reviewer");
  const note = document.getElementById("identity-note");
  const attestation = document.getElementById("identity-attest");
  reviewer.value = existing?.reviewer || "";
  note.value = existing?.note || "";
  attestation.checked = false;
  if (existing) {
    const saved = identityEl("p", "Previously recorded locally: " + existing.decision + " · " + existing.reviewed_at, "identity-saved");
    host.append(saved);
  }
  const canDecide = () => !!reviewer.value.trim() && note.value.trim().length >= 20 && attestation.checked;
  const update = () => {
    const allowed = canDecide();
    document.getElementById("identity-confirm").disabled = !allowed || existing?.decision === "confirmed";
    document.getElementById("identity-reject").disabled = !allowed || existing?.decision === "confirmed";
  };
  reviewer.oninput = update;
  note.oninput = update;
  attestation.onchange = update;
  update();
}

function renderIdentityReview() {
  const candidateSelect = document.getElementById("identity-candidate");
  const issuerSelect = document.getElementById("identity-issuer");
  const status = document.getElementById("identity-status");
  if (!candidateSelect || candidateSelect.dataset.ready) return;
  candidateSelect.dataset.ready = "true";
  populateIdentityIssuerSelect();
  document.getElementById("identity-import").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 512000) throw Error("Candidate file exceeds the 512 KB response cap.");
      gleifReviewSnapshot = validateIdentitySnapshot(JSON.parse(await file.text()));
      candidateSelect.replaceChildren(new Option("Select a GLEIF candidate", ""));
      for (const candidate of gleifReviewSnapshot.candidates)
        candidateSelect.append(new Option(candidate.legal_name + " · " + candidate.lei, candidate.candidate_id));
      candidateSelect.disabled = gleifReviewSnapshot.candidates.length === 0;
      document.getElementById("identity-export").disabled = !identityReviewRecords().some((r) => r.decision === "confirmed");
      status.textContent = gleifReviewSnapshot.candidates.length + " candidates loaded from " + gleifReviewSnapshot.query + ". Retrieved " + gleifReviewSnapshot.retrieved_at + ". Snapshot stays in this tab.";
      appendIdentityEvidence(null, null);
    } catch (error) {
      gleifReviewSnapshot = null;
      candidateSelect.replaceChildren(new Option("Import candidates first", ""));
      candidateSelect.disabled = true;
      status.textContent = error.message || "Could not read candidate file.";
    }
  });
  candidateSelect.addEventListener("change", () => appendIdentityEvidence(selectedIdentityCandidate(), selectedIdentityIssuer()));
  issuerSelect.addEventListener("change", () => appendIdentityEvidence(selectedIdentityCandidate(), selectedIdentityIssuer()));
  for (const [id, decision] of [["identity-confirm", "confirmed"], ["identity-reject", "rejected"]]) {
    document.getElementById(id).addEventListener("click", () => {
      const candidate = selectedIdentityCandidate(), issuer = selectedIdentityIssuer();
      const reviewer = document.getElementById("identity-reviewer").value.trim();
      const note = document.getElementById("identity-note").value.trim();
      if (!candidate || !issuer || !reviewer || note.length < 20 || !document.getElementById("identity-attest").checked) return;
      const records = identityReviewRecords().filter((item) => item.candidate_id !== candidate.candidate_id);
      records.push({candidate_id:candidate.candidate_id, lei:candidate.lei, cik:issuer.cik,
        ticker:issuer.ticker, issuer_name:issuer.name, reviewer, note, decision,
        reviewed_at:new Date().toISOString(), source_snapshot:gleifReviewSnapshot.retrieved_at});
      try {
        saveIdentityReviewRecords(records);
        status.textContent = decision === "confirmed"
          ? "Confirmation recorded in this browser. Export the ledger and apply it to the private issuer master with the command below."
          : "Rejection recorded in this browser; it did not change the issuer master.";
        appendIdentityEvidence(candidate, issuer);
        document.getElementById("identity-export").disabled = !records.some((r) => r.decision === "confirmed");
      } catch {
        status.textContent = "Browser storage is unavailable or full. Export or clear saved review records before continuing.";
      }
    });
  }
  document.getElementById("identity-export").addEventListener("click", () => {
    const decisions = identityReviewRecords().filter((item) => item.decision === "confirmed");
    if (!decisions.length) return;
    const blob = new Blob([JSON.stringify({format:"yelsky-gleif-review-v1", exported_at:new Date().toISOString(), decisions}, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = "yelsky-gleif-review-ledger.json"; link.click(); URL.revokeObjectURL(url);
    status.textContent = decisions.length + " confirmed review(s) exported. Apply them to the private database using the displayed CLI command.";
  });
  document.getElementById("identity-clear").addEventListener("click", () => {
    gleifReviewSnapshot = null;
    candidateSelect.replaceChildren(new Option("Import candidates first", "")); candidateSelect.disabled = true;
    document.getElementById("identity-evidence").replaceChildren(); document.getElementById("identity-decision").hidden = true;
    document.getElementById("identity-export").disabled = !identityReviewRecords().some((r) => r.decision === "confirmed");
    status.textContent = "Imported candidate queue cleared from this tab. Your recorded review ledger remains in this browser.";
  });
}
