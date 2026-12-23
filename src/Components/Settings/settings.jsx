import "./settings.scss";

export default function Settings({ settings, setSettings, toast }) {
  const update = (key, value) => setSettings({ ...settings, [key]: value });

  return (
    <div className="settings">
      <div className="page-head">
        <div>
          <p className="kicker">Station setup</p>
          <h1>Settings</h1>
          <p className="sub">
            Tune the checks for your bench lighting and part size.
            Settings are saved on this device.
          </p>
        </div>
      </div>

      <div className="settings-grid">
        <section className="panel">
          <h2>Check sensitivity</h2>

          <div className="slider-row">
            <div>
              <strong>Epoxy sensitivity</strong>
              <span>Higher flags low and high epoxy sooner.</span>
            </div>
            <output>{settings.epoxySensitivity} / 10</output>
          </div>
          <input
            type="range"
            min="1"
            max="10"
            value={settings.epoxySensitivity}
            onChange={(e) => update("epoxySensitivity", Number(e.target.value))}
          />

          <div className="slider-row">
            <div>
              <strong>FOD sensitivity</strong>
              <span>Higher flags smaller debris around the part.</span>
            </div>
            <output>{settings.fodSensitivity} / 10</output>
          </div>
          <input
            type="range"
            min="1"
            max="10"
            value={settings.fodSensitivity}
            onChange={(e) => update("fodSensitivity", Number(e.target.value))}
          />

          <p className="settings-note">
            If good parts keep failing, lower the sensitivity one step and
            re-check a known good part. If defects are passing, raise it.
          </p>
        </section>

        <section className="panel">
          <h2>Camera and sound</h2>

          <label className="toggle-row">
            <div>
              <strong>Mirror camera</strong>
              <span>Flip the preview like a mirror. Useful with a front camera.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.mirrorCamera}
              onChange={(e) => update("mirrorCamera", e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Result sound</strong>
              <span>Short beep after each inspection - high for pass, low otherwise.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => update("sound", e.target.checked)}
            />
          </label>

          <button
            className="btn"
            onClick={() => {
              setSettings({
                epoxySensitivity: 5,
                fodSensitivity: 5,
                mirrorCamera: false,
                sound: true,
              });
              toast("Settings reset to standard.");
            }}
          >
            Reset to standard
          </button>
        </section>

        <section className="panel about">
          <h2>About this station</h2>
          <p>
            Zenas Vision is a personal final-vision inspection project:
            React and SCSS front end, browser camera capture, and image
            checks for epoxy level, FOD, pin alignment and socket seating.
          </p>
          <p>
            It is an operator assistant, not a certified inspection system.
            A production version would be trained on labelled photos of
            real good and defective parts from the line, then validated
            against the quality standard before use.
          </p>
          <div className="about-facts">
            <span className="pill info">React</span>
            <span className="pill info">SCSS</span>
            <span className="pill info">Camera API</span>
            <span className="pill info">Netlify</span>
          </div>
        </section>
      </div>
    </div>
  );
}
