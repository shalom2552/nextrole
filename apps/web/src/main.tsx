import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { applyCachedAccent } from "./settings/accent";

const root = document.getElementById("root");
if (!root) throw new Error("#root element not found");

applyCachedAccent();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
