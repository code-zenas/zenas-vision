import "./guide.scss";

// small drawings so a new operator can see what each result means
function Diagram({ kind }) {
  const epoxy =
    kind === "low-epoxy" ? (
      <>
        <ellipse cx="86" cy="104" rx="17" ry="7" fill="#b96f16" />
        <ellipse cx="122" cy="106" rx="13" ry="6" fill="#b96f16" />
      </>
    ) : kind === "high-epoxy" ? (
      <>
        <ellipse cx="100" cy="102" rx="62" ry="24" fill="#b96f16" />
        <ellipse cx="52" cy="112" rx="28" ry="14" fill="#8a5410" />
        <ellipse cx="150" cy="112" rx="28" ry="14" fill="#8a5410" />
      </>
    ) : (
      <ellipse cx="100" cy="104" rx="44" ry="14" fill="#b96f16" />
    );

  return (
    <svg viewBox="0 0 200 140" className="diagram" aria-hidden="true">
      <rect x="0" y="0" width="200" height="140" rx="12" fill="#382a1e" />
      <rect x="88" y="104" width="24" height="36" rx="6" fill="#4a3826" />
      <rect x="42" y="30" width="116" height="78" rx="14" fill="#54402c" stroke="#e8b07d" strokeOpacity="0.45" />
      <rect x="56" y="42" width="88" height="46" rx="9" fill="#2a1f16" />
      {[68, 88, 108, 128].map((x, i) => (
        <g key={x}>
          <circle
            cx={kind === "bent-pin" && i === 2 ? x + 7 : x}
            cy={kind === "bent-pin" && i === 2 ? 60 : 56}
            r="6"
            fill="#d9a93f"
          />
          <circle cx={x} cy="78" r="7" fill="#1d140c" stroke="#e6d3b8" strokeWidth="2.4" />
        </g>
      ))}
      {epoxy}
      {kind === "dirty-shell" && (
        <g fill="rgba(12,10,8,0.75)">
          <ellipse cx="50" cy="58" rx="9" ry="17" />
          <ellipse cx="48" cy="92" rx="7" ry="13" />
          <ellipse cx="151" cy="62" rx="9" ry="18" />
          <ellipse cx="153" cy="94" rx="7" ry="12" />
        </g>
      )}
      {kind === "fod" && (
        <g stroke="#e8f2ff" strokeWidth="3" fill="none">
          <path d="M18 118 Q38 100 54 120" />
          <path d="M152 24 Q172 38 160 56" stroke="#ffb340" />
        </g>
      )}
      {kind === "fod" &&
        [[26, 34], [176, 108], [166, 82]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" fill="#ff5d6c" />
        ))}
    </svg>
  );
}

const CARDS = [
  {
    kind: "good",
    title: "Good part",
    status: "pass",
    label: "Accept",
    text: "Pins straight and even, sockets seated, epoxy fill even around the seal, work area clean.",
  },
  {
    kind: "low-epoxy",
    title: "Low epoxy",
    status: "fail",
    label: "Rework / reject",
    text: "Seal area is patchy or open. Moisture and dust can get in. Do not release - send for rework per the work instruction.",
  },
  {
    kind: "high-epoxy",
    title: "High epoxy",
    status: "review",
    label: "Review",
    text: "Excess epoxy is spreading outside the seal area or onto contacts. Clean-up or rework is needed before release.",
  },
  {
    kind: "fod",
    title: "FOD present",
    status: "fail",
    label: "Stop and clean",
    text: "Wire clippings, shavings or loose material near the part. Remove the debris, check the part again, then re-inspect.",
  },
  {
    kind: "bent-pin",
    title: "Bent or uneven pin",
    status: "review",
    label: "Review",
    text: "One contact sits out of line with the rest. Confirm with a straight edge view - never force a bent pin back without instruction.",
  },
  {
    kind: "dirty-shell",
    title: "Dirty shell",
    status: "review",
    label: "Clean and re-check",
    text: "Dirt, smudges or scratches on the left or right shell edge. Wipe the shell clean, then inspect that side again. Check both sides of the part.",
  },
  {
    kind: "good",
    title: "Socket not seated",
    status: "review",
    label: "Review",
    text: "A socket sits high or its opening looks blocked. Confirm full seating and that the spring contact is visible and centred.",
  },
];

const STEPS = [
  "Clean the bench and remove any loose material before starting the lot.",
  "Check the lot and work order on screen match the traveller in hand.",
  "Pick the part profile (for example Micro-D 21 contacts) so the expected pin count is set for you.",
  "Detect first: hold the part to the camera until the green tracking box locks on it, like face tracking. No box means no part detected - fix light or angle.",
  "Capture, run the inspection, and read every check - not only the final result.",
  "Count the small dots against the expected total. Count is never more than expected; less can mean a missing contact.",
  "Flip the part over and repeat on the back side - shell, epoxy and contacts, both sides.",
  "Check the mounting hardware on both ends and the insert face for cracks.",
  "On the back side, compare the wire colour order with the wiring code.",
  "Accept, rework or reject. Add a note for anything unusual.",
  "Tick operator sign-off only after you checked the part yourself, then save the record.",
  "For REVIEW or FAIL parts, save the photo to the defect library with its label.",
  "At end of shift, check the quality dashboard and export the CSV or shift report.",
];

export default function Guide() {
  return (
    <div className="guide">
      <div className="page-head">
        <div>
          <p className="kicker">Reference</p>
          <h1>Inspection guide</h1>
          <p className="sub">
            What each result looks like, and the standard steps for every
            part at final vision.
          </p>
        </div>
      </div>

      <section className="guide-grid">
        {CARDS.map((card) => (
          <article key={card.title} className="guide-card panel">
            <Diagram kind={card.kind} />
            <div className="guide-top">
              <h2>{card.title}</h2>
              <span className={`pill ${card.status}`}>{card.label}</span>
            </div>
            <p>{card.text}</p>
          </article>
        ))}
      </section>

      <section className="panel standard">
        <h2>Standard work - every part</h2>
        <ol>
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="standard-note">
          This station is an inspection assistant. If the screen result and
          your eyes disagree, trust the work instruction and ask the lead -
          do not release a part you are unsure about.
        </p>
      </section>
    </div>
  );
}
