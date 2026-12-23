import { useState } from "react";
import Login from "./Components/Login/login";

export default function App() {
  const [user, setUser] = useState(() => sessionStorage.getItem("zv-user") || "");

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

  return <main style={{ padding: 40 }}>Signed in as {user}. Dashboard coming next.</main>;
}
