import React from "react";
import ReactDOM from "react-dom/client";
import StayCoAppRoot from "@/apps/StayCoAppRoot";
import { createGuestRouter } from "@/apps/guestRouter";
import "@/index.css";

const router = createGuestRouter();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StayCoAppRoot router={router} loadingLabel="Loading StayCo..." />
  </React.StrictMode>,
);
