import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import { HashRedirect } from "./HashRedirect";
import { HomePage } from "../features/home/HomePage";
import { MapsPage } from "../features/network/MapsPage";
import { ServersPage } from "../features/network/ServersPage";
import { PrivacyPage } from "../features/privacy/PrivacyPage";
import { appBasename } from "../lib/basePath";

/** Parked surfaces redirect into the active product (Maps / Servers). */
function Parked({ to }: { to: string }) {
  return <Navigate to={to} replace />;
}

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

          <Route path="tools/recommend" element={<Parked to="/maps" />} />
          <Route path="tools/*" element={<Parked to="/" />} />
          <Route path="cfg" element={<Parked to="/" />} />
          <Route path="learn" element={<Parked to="/" />} />
          <Route path="mechanics" element={<Parked to="/" />} />
          <Route path="resources" element={<Parked to="/" />} />
          <Route
            path="network"
            element={<Navigate to={{ pathname: "/servers", search: "?net=academy" }} replace />}
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
