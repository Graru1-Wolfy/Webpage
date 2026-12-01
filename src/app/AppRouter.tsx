import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import { HashRedirect } from "./HashRedirect";
import { HomePage } from "../pages/HomePage";
import { MapsPage } from "../pages/MapsPage";
import { ServersPage } from "../pages/ServersPage";
import { PrivacyPage } from "../pages/PrivacyPage";
import { appBasename } from "../shared/basePath";

export function AppRouter() {
  return (
    <BrowserRouter basename={appBasename()}>
      <HashRedirect />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="maps" element={<MapsPage />} />
          <Route path="servers" element={<ServersPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
