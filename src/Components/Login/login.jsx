import { useState } from "react";
import logo from "../../Assets/logo.png";
import "./login.scss";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (username.trim().toLowerCase() === "zenas" && password === "zenas") {
      onLogin(username.trim().toLowerCase());
    } else {
      setError("Wrong username or password. Try again.");
      setShake(true);
      setTimeout(() => setShake(false), 450);
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand">
        <img src={logo} alt="Zenas Vision logo" className="login-logo" />
        <p className="login-kicker">Final Vision Inspection</p>
        <h1>Zenas Vision</h1>
        <p className="login-sub">
          Camera based final inspection for connector manufacturing.
          Check pins, sockets, epoxy level and FOD before the part
          leaves the station.
        </p>
        <ul className="login-points">
          <li><span>01</span> Live camera capture and part framing</li>
          <li><span>02</span> Epoxy level - low, normal or high</li>
          <li><span>03</span> FOD detection around the work area</li>
          <li><span>04</span> Pass, rework and reject records for every lot</li>
        </ul>
      </section>

      <section className={`login-card ${shake ? "shake" : ""}`}>
        <img src={logo} alt="" className="login-card-logo" />
        <h2>Operator sign in</h2>
        <p className="login-card-sub">Sign in to open the inspection station.</p>

        <form onSubmit={submit}>
          <label className="field">
            <span>Username</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              autoComplete="username"
              autoFocus
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="password-row">
              <input
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="btn small"
                onClick={() => setShow(!show)}
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </label>

          {error && <p className="login-error">{error}</p>}

          <button type="submit" className="btn primary login-btn">
            Open inspection station
          </button>
        </form>

        <p className="login-note">
          Demo access - username <strong>zenas</strong>, password{" "}
          <strong>zenas</strong>
        </p>
      </section>
    </main>
  );
}
