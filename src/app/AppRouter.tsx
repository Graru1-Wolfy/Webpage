import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import { HashRedirect } from "./HashRedirect";
import { HomePage } from "../features/home/HomePage";
import { NetworkPage } from "../features/network/NetworkPage";
import { MapsPage } from "../features/network/MapsPage";
import { ServersPage } from "../features/network/ServersPage";
import { LearnPage } from "../features/learn/LearnPage";
import { MechanicsPage } from "../features/learn/MechanicsPage";
import { ResourcesPage } from "../features/learn/ResourcesPage";
import { ToolsPage } from "../features/tools/ToolsPage";
import { BouncePage } from "../features/tools/BouncePage";
import { RecommendPage } from "../features/tools/RecommendPage";
import { HudsPage } from "../features/tools/HudsPage";
import { CommunityPage } from "../features/tools/CommunityPage";
import { CfgPage } from "../features/cfg/CfgPage";
import { PrivacyPage } from "../features/privacy/PrivacyPage";
import { appBasename } from "../lib/basePath";

export function AppRouter() {
  return (
    <BrowserRouter basename={appBasename()}>
      <HashRedirect />
      <Routes>
        <Route path="/cfg" element={<CfgPage />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="maps" element={<MapsPage />} />
          <Route path="servers" element={<ServersPage />} />
          <Route path="network" element={<NetworkPage />} />
          <Route path="learn" element={<LearnPage />} />
          <Route path="mechanics" element={<MechanicsPage />} />
          <Route path="resources" element={<ResourcesPage />} />
          <Route path="tools" element={<ToolsPage />} />
          <Route path="tools/bounce" element={<BouncePage />} />
          <Route path="tools/recommend" element={<RecommendPage />} />
          <Route path="tools/huds" element={<HudsPage />} />
          <Route path="tools/community" element={<CommunityPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
