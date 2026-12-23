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
