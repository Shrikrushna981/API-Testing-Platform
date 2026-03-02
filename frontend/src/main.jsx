import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import "./index.css";
import { createLogger } from "./utils/logger";

const basePath = import.meta.env.VITE_APP_BASE_PATH || "/testing";
const logger = createLogger("app");

logger.info("Frontend bootstrap started", { basePath, mode: import.meta.env.MODE });

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter basename={basePath}>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
