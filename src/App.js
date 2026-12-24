import { useEffect, useState } from "react";
import Login from "./Components/Login/login";
import Shell from "./Components/Shell/shell";
import Inspection from "./Components/Inspection/inspection";
import History from "./Components/History/history";
import Defects from "./Components/Defects/defects";
import Guide from "./Components/Guide/guide";
import Settings from "./Components/Settings/settings";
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
  const [defects, setDefects] = useState(() => load("zv-defects", []));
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

  useEffect(() => {
    try {
      localStorage.setItem("zv-defects", JSON.stringify(defects.slice(0, 60)));
    } catch (e) {
      // photos are big, storage can fill up
    }
  }, [defects]);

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
        {view === "inspection" && (
          <Inspection
            history={history}
            settings={settings}
            user={user}
            addRecord={(record) => setHistory((h) => [record, ...h])}
            addDefect={(defect) => setDefects((d) => [defect, ...d])}
            defects={defects}
            toast={toast}
          />
        )}
        {view === "history" && (
          <History
            history={history}
            clearHistory={() => setHistory([])}
            toast={toast}
          />
        )}
        {view === "defects" && (
          <Defects defects={defects} setDefects={setDefects} toast={toast} />
        )}
        {view === "guide" && <Guide />}
        {view === "settings" && (
          <Settings settings={settings} setSettings={setSettings} toast={toast} />
        )}
      </Shell>
      {toastText && <div className="toast">{toastText}</div>}
    </>
  );
}
