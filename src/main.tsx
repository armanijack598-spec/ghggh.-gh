import React from "react";
import { createRoot } from "react-dom/client";
import KillerLab from "./KillerLab";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><KillerLab /></React.StrictMode>
);
