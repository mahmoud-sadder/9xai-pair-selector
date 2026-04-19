import { useEffect, useState } from "react";
import Admin from "./Admin";
import Dashboard from "./Dashboard";
import Reset from "./Reset";

export default function App() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onNav = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onNav);
    return () => window.removeEventListener("popstate", onNav);
  }, []);

  const clean = path.replace(/\/$/, "");
  if (clean === "/admin") return <Admin />;
  if (clean === "/reseting") return <Reset />;
  return <Dashboard />;
}
