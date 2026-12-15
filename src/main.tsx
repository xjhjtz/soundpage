import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ToastProvider } from "./components/ui";
import { applyTheme, readCachedTheme } from "./lib/theme";
import "./styles.css";

// Set the cached theme before the first paint so a dark session never flashes
// the warm paper canvas while the project store is loading.
applyTheme(readCachedTheme());

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </React.StrictMode>,
);
