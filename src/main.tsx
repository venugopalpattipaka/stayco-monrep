import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import GuestBookingInvoice from "./GuestBookingInvoice";
import HostReports from "./HostReports";
import "./index.css";

const root = document.getElementById("root")!;
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    {window.location.pathname === "/booking-invoice" ? <GuestBookingInvoice /> : ["/host-reports", "/host-account/reports"].includes(window.location.pathname) ? <HostReports /> : <App />}
  </React.StrictMode>,
);
