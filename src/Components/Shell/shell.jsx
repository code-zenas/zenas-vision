import logo from "../../Assets/logo.png";
import "./shell.scss";

const NAV = [
  { id: "inspection", name: "Inspection", icon: "◎" },
  { id: "history", name: "History", icon: "▤" },
  { id: "defects", name: "Defects", icon: "▣" },
  { id: "guide", name: "Guide", icon: "▦" },
  { id: "settings", name: "Settings", icon: "⚙" },
];

export default function Shell({ view, setView, user, onLogout, children }) {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src={logo} alt="Zenas Vision logo" />
          <div>
            <strong>Zenas Vision</strong>
            <span>Final inspection</span>
          </div>
        </div>

        <nav>
          {NAV.map((item) => (
            <button
              key={item.id}
              className={view === item.id ? "active" : ""}
              onClick={() => setView(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="operator">
            <span className="avatar">{user.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user}</strong>
              <span>Operator</span>
            </div>
          </div>
          <button className="btn small" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="content">{children}</main>
    </div>
  );
}
