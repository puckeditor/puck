import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={<p>Loading...</p>}>
      <App />
    </Suspense>
  </StrictMode>
);
