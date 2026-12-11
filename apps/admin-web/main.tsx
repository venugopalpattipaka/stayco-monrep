import React from "react";
import ReactDOM from "react-dom/client";
import StayCoAppRoot from "@/apps/StayCoAppRoot";
import { createAdminRouter } from "@/apps/adminRouter";
import "@/index.css";

const router = createAdminRouter();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StayCoAppRoot router={router} loadingLabel="Loading StayCo Admin..." />
  </React.StrictMode>,
);
