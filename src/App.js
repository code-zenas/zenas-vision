import { useEffect, useState } from "react";
import Login from "./Components/Login/login";
import Shell from "./Components/Shell/shell";
import Inspection from "./Components/Inspection/inspection";
import { sampleHistory } from "./data/parts";

const DEFAULT_SETTINGS = {
  epoxySensitivity: 5,
  fodSensitivity: 5,
  mirrorCamera: false,
  sound: true,
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

export default function App() {
  const [user, setUser] = useState(() => sessionStorage.getItem("zv-user") || "");
  const [view, setView] = useState("inspection");
  const [history, setHistory] = useState(() => load("zv-history", null) || sampleHistory());
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...load("zv-settings", {}),
  }));
  const [toastText, setToastText] = useState("");

  useEffect(() => {
    localStorage.setItem("zv-history", JSON.stringify(history.slice(0, 120)));
  }, [history]);

  useEffect(() => {
    localStorage.setItem("zv-settings", JSON.stringify(settings));
  }, [settings]);

  const toast = (text) => {
    setToastText(text);
    setTimeout(() => setToastText(""), 3200);
  };

  if (!user) {
    return (
      <Login
        onLogin={(name) => {
          sessionStorage.setItem("zv-user", name);
          setUser(name);
        }}
      />
    );
  }

  return (
    <>
      <Shell
        view={view}
        setView={setView}
        user={user}
        onLogout={() => {
          sessionStorage.removeItem("zv-user");
          setUser("");
          setView("inspection");
        }}
      >
        {true && (
          <Inspection
            history={history}
            settings={settings}
            user={user}
            addRecord={(record) => setHistory((h) => [record, ...h])}
            toast={toast}
          />
        )}
                              </Shell>
      {toastText && <div className="toast">{toastText}</div>}
    </>
  );
}
