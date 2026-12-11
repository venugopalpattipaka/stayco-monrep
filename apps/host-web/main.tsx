import React from "react";
import ReactDOM from "react-dom/client";
import StayCoAppRoot from "@/apps/StayCoAppRoot";
import { createHostRouter } from "@/apps/hostRouter";
import "@/index.css";

const router = createHostRouter();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StayCoAppRoot router={router} loadingLabel="Loading StayCo Host Portal..." />
  </React.StrictMode>,
);
