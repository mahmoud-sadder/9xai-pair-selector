import { useEffect, useState } from "react";
import Admin from "./Admin";
import Dashboard from "./Dashboard";

export default function App() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onNav = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onNav);
    return () => window.removeEventListener("popstate", onNav);
  }, []);

  if (path.replace(/\/$/, "") === "/admin") return <Admin />;
  return <Dashboard />;
}
