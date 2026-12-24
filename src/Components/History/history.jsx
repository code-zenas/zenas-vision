import { useMemo, useState } from "react";
import "./history.scss";

const FILTERS = [
  { id: "all", name: "All" },
  { id: "pass", name: "Pass" },
  { id: "review", name: "Review" },
  { id: "fail", name: "Fail" },
];

export default function History({ history, clearHistory, toast }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const rows = useMemo(
    () =>
      history.filter((h) => {
        const matchFilter = filter === "all" || h.result === filter;
        const text = `${h.part} ${h.lot} ${h.workOrder} ${h.disposition}`.toLowerCase();
        return matchFilter && text.includes(search.toLowerCase());
      }),
    [history, filter, search]
  );

  // quality numbers for the dashboard
  const quality = useMemo(() => {
    const total = history.length;
    const pass = history.filter((h) => h.result === "pass").length;
    const defects = [
      ["Low epoxy", history.filter((h) => h.epoxy === "Low").length],
      ["High epoxy", history.filter((h) => h.epoxy === "High").length],
      ["Epoxy not visible", history.filter((h) => h.epoxy === "Not visible").length],
      ["FOD detected", history.filter((h) => h.fod && h.fod !== "Clear").length],
      [
        "Shell check / dirty",
        history.filter((h) => h.shell && /Check|Dirty/.test(h.shell)).length,
      ],
      ["Review result", history.filter((h) => h.result === "review").length],
      ["Fail result", history.filter((h) => h.result === "fail").length],
    ]
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1]);
    const shifts = ["1st shift", "2nd shift", "3rd shift"].map((name) => {
      const rowsForShift = history.filter((h) => (h.shift || "2nd shift") === name);
      const passed = rowsForShift.filter((h) => h.result === "pass").length;
      return {
        name,
        total: rowsForShift.length,
        rate: rowsForShift.length
          ? Math.round((passed / rowsForShift.length) * 100)
          : null,
      };
    });
    return {
      total,
      pass,
      yieldRate: total ? Math.round((pass / total) * 100) : 0,
      defects,
      maxDefect: Math.max(1, ...defects.map(([, n]) => n)),
      shifts,
    };
  }, [history]);

  // printable shift report, save as PDF from the print window
  const printReport = () => {
    const win = window.open("", "_blank");
    if (!win) {
      toast("Popup was blocked. Allow popups to print the report.");
      return;
    }
    const rowsHtml = rows
      .map(
        (h) =>
          `<tr><td>${new Date(h.time).toLocaleString()}</td><td>${h.part}</td>` +
          `<td>${h.result.toUpperCase()}</td><td>${h.epoxy}</td><td>${h.fod}</td>` +
          `<td>${h.contacts ?? ""}</td><td>${h.shell || ""}</td>` +
          `<td>${h.lot} / ${h.workOrder}</td><td>${h.operator}</td>` +
          `<td>${h.disposition}</td></tr>`
      )
      .join("");
    win.document.write(
      `<html><head><title>Zenas Vision shift report</title>` +
        `<style>body{font-family:Arial,sans-serif;padding:28px;color:#12233d}` +
        `table{border-collapse:collapse;width:100%;font-size:12px}` +
        `th,td{border:1px solid #c9d6e8;padding:6px;text-align:left}` +
        `th{background:#eaf2fd}</style></head><body>` +
        `<h1>Zenas Vision - shift report</h1>` +
        `<p>${new Date().toLocaleString()} - ${quality.total} inspected, ` +
        `first-pass yield ${quality.yieldRate}%</p>` +
        `<table><thead><tr><th>Time</th><th>Part</th><th>Result</th>` +
        `<th>Epoxy</th><th>FOD</th><th>Contacts</th><th>Shell L/R</th>` +
        `<th>Lot / WO</th><th>Operator</th><th>Disposition</th></tr></thead>` +
        `<tbody>${rowsHtml}</tbody></table>` +
        `<p>Operator sign-off: ______________________</p>` +
        `</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };

  const exportCsv = () => {
    const head = "Time,Part,Side,Result,Epoxy,FOD,Contacts,Shell L/R,Confidence,Lot,Work order,Operator,Disposition,Note";
    const lines = rows.map((h) =>
      [
        new Date(h.time).toLocaleString(),
        h.part,
        h.side || "",
        h.result,
        h.epoxy,
        h.fod,
        h.contacts ?? "",
        h.shell || "",
        `${h.confidence}%`,
        h.lot,
        h.workOrder,
        h.operator,
        h.disposition,
        (h.note || "").replaceAll(",", ";"),
      ].join(",")
    );
    const blob = new Blob([[head, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zenas-vision-inspections.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast("CSV report downloaded.");
  };

  return (
    <div className="history">
      <div className="page-head">
        <div>
          <p className="kicker">Records</p>
          <h1>Inspection history</h1>
          <p className="sub">
            Every saved inspection on this device. Filter by result,
            search by lot or work order, and export a CSV report.
          </p>
        </div>
        <div className="history-actions">
          <button className="btn" onClick={exportCsv} disabled={!rows.length}>
            Export CSV
          </button>
          <button className="btn" onClick={printReport} disabled={!rows.length}>
            Shift report (PDF)
          </button>
          <button
            className="btn bad"
            onClick={() => {
              clearHistory();
              toast("History cleared.");
            }}
            disabled={!history.length}
          >
            Clear history
          </button>
        </div>
      </div>

      <section className="panel quality-panel">
        <div className="panel-head"><h2>Quality dashboard</h2></div>
        <div className="quality-grid">
          <div className="quality-yield">
            <span>First-pass yield</span>
            <strong>{quality.yieldRate}%</strong>
            <small>
              {quality.pass} of {quality.total} passed first time
            </small>
            <div className="shift-list">
              {quality.shifts.map((sh) => (
                <p key={sh.name}>
                  {sh.name}:{" "}
                  {sh.rate === null ? "no records" : `${sh.rate}% pass (${sh.total})`}
                </p>
              ))}
            </div>
          </div>
          <div className="pareto">
            <span className="pareto-title">Top defect reasons</span>
            {quality.defects.length === 0 && (
              <p className="empty-text">No defects recorded yet.</p>
            )}
            {quality.defects.map(([name, n]) => (
              <div className="pareto-row" key={name}>
                <span>{name}</span>
                <div className="pareto-bar">
                  <i style={{ width: `${(n / quality.maxDefect) * 100}%` }} />
                </div>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="history-tools panel">
        <div className="filter-row">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              className={`btn small ${filter === f.id ? "primary" : ""}`}
              onClick={() => setFilter(f.id)}
            >
              {f.name}
            </button>
          ))}
        </div>
        <input
          className="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search part, lot, work order..."
        />
      </div>

      <section className="panel table-panel">
        {rows.length === 0 ? (
          <p className="empty-text">
            No records match. Run an inspection and save the record, and it
            will appear here.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Time</th>
                  <th>Part</th>
                  <th>Result</th>
                  <th>Epoxy</th>
                  <th>FOD</th>
                  <th>Confidence</th>
                  <th>Lot / WO</th>
                  <th>Disposition</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h) => (
                  <tr key={h.id}>
                    <td>
                      {h.thumb ? (
                        <img src={h.thumb} alt="" className="thumb" />
                      ) : (
                        <span className="thumb empty">Sample</span>
                      )}
                    </td>
                    <td>
                      {new Date(h.time).toLocaleDateString()}
                      <small>{new Date(h.time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>
                    </td>
                    <td>
                      <strong>{h.part}</strong>
                      <small>
                        {h.side || "Front side"}
                        {h.contacts !== undefined && h.contacts !== ""
                          ? ` - ${h.contacts} contacts`
                          : ""}
                        {h.shell ? ` - shell ${h.shell}` : ""}
                      </small>
                      {h.note && <small>{h.note}</small>}
                    </td>
                    <td>
                      <span className={`pill ${h.result}`}>
                        {h.result.toUpperCase()}
                      </span>
                    </td>
                    <td>{h.epoxy}</td>
                    <td>{h.fod}</td>
                    <td>{h.confidence}%</td>
                    <td>
                      {h.lot}
                      <small>{h.workOrder}</small>
                    </td>
                    <td>{h.disposition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="history-note">
        Records are stored in this browser only. Export the CSV at the end
        of the shift if the lot record needs to be kept.
      </p>
    </div>
  );
}
