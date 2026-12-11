import React from "react";
import ReactDOM from "react-dom/client";
import StayCoAppRoot from "@/apps/StayCoAppRoot";
import { createSupportRouter } from "@/apps/supportRouter";
import "@/index.css";

const router = createSupportRouter();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StayCoAppRoot router={router} loadingLabel="Loading StayCo Support Desk..." />
  </React.StrictMode>,
);
