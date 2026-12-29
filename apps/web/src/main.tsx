import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { sweepDraftCopies } from "./components/draft-copy";
import "./index.css";
import { applyCachedAccent } from "./settings/accent";
import { applyCachedMotion, restartCssAnimationsOnTheirFrame } from "./settings/motion";

const root = document.getElementById("root");
if (!root) throw new Error("#root element not found");

applyCachedAccent();
applyCachedMotion();
restartCssAnimationsOnTheirFrame();
sweepDraftCopies();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
