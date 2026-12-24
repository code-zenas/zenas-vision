import "./defects.scss";

// labelled defect photos, for training and review later
export default function Defects({ defects, setDefects, toast }) {
  const remove = (id) => {
    setDefects(defects.filter((d) => d.id !== id));
    toast("Removed from defect library.");
  };

  const exportList = () => {
    const head = "Time,Label,Result,Part,Profile,Lot,Side";
    const lines = defects.map((d) =>
      [
        new Date(d.time).toLocaleString(),
        (d.label || "").replaceAll(",", ";"),
        d.result,
        d.part,
        d.profile || "",
        d.lot || "",
        d.side || "",
      ].join(",")
    );
    const blob = new Blob([[head, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zenas-vision-defect-library.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast("Defect list downloaded.");
  };

  return (
    <div className="defects">
      <div className="page-head">
        <div>
          <p className="kicker">Training set</p>
          <h1>Defect library</h1>
          <p className="sub">
            Labelled photos of review and fail parts. A good library of
            real defects is what a future trained model needs.
          </p>
        </div>
        <button className="btn" onClick={exportList} disabled={!defects.length}>
          Export list CSV
        </button>
      </div>

      {defects.length === 0 ? (
        <section className="panel">
          <p className="empty-text">
            No defect photos yet. When a part gets REVIEW or FAIL, use
            "Save photo to defect library" on the inspection page.
          </p>
        </section>
      ) : (
        <div className="defect-grid">
          {defects.map((d) => (
            <article className="panel defect-card" key={d.id}>
              <img src={d.thumb} alt={d.label} />
              <div className="defect-body">
                <span className={`pill ${d.result}`}>{d.result.toUpperCase()}</span>
                <strong>{d.label}</strong>
                <small>
                  {d.part}
                  {d.profile ? ` - ${d.profile}` : ""}
                </small>
                <small>
                  {d.lot} - {d.side} - {new Date(d.time).toLocaleString()}
                </small>
                <button className="btn small bad" onClick={() => remove(d.id)}>
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
