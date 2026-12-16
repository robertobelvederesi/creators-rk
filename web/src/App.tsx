import { Navigate, Route, Routes } from "react-router-dom";
import { AgencyShell, BrandShell, CreatorShell } from "./components/Shell";
import { Loading } from "./components/ui";
import { Login, MediaKit, Signup } from "./pages/auth/Auth";
import { Dashboard } from "./pages/agency/Dashboard";
import { Board } from "./pages/agency/Board";
import { CampaignDetail, Campaigns } from "./pages/agency/Campaigns";
import { Approvals, ReviewContent } from "./pages/agency/Approvals";
import { CreatorDetail, Creators } from "./pages/agency/Creators";
import { BrandDetail, Brands, Contracts, Segments } from "./pages/agency/People";
import { WhatsAppCentral } from "./pages/agency/WhatsApp";
import { Lives, Shipping, Usage } from "./pages/agency/Ops";
import { Finance, Results, Sales } from "./pages/agency/Money";
import { Engagement } from "./pages/agency/Engagement";
import { SettingsPage } from "./pages/agency/Settings";
import { BrandCampaign, BrandCampaignNew, BrandCampaigns, BrandHome, BrandResults, BrandReview, BrandReviewList, Library, Showcase, ShowcaseCreator } from "./pages/brand/Brand";
import { CreatorHome, CreatorLives, Earnings, Links, Missions, Opportunities, Opportunity, Profile } from "./pages/creator/Creator";
import { homeOf, useSession } from "./session";

export function App() {
  const { me, loading } = useSession();
  if (loading) return <Loading />;
  const role = me?.user.role;
  return (
    <Routes>
      <Route path="/kit/:slug" element={<MediaKit />} />
      <Route path="/entrar" element={me ? <Navigate to={homeOf(role)} replace /> : <Login />} />
      <Route path="/cadastro" element={me ? <Navigate to={homeOf(role)} replace /> : <Signup />} />
      {role === "agency" && (
        <Route path="/agencia/*" element={<AgencyShell><Routes>
          <Route index element={<Dashboard />} />
          <Route path="quadro" element={<Board />} />
          <Route path="aprovacoes" element={<Approvals />} />
          <Route path="aprovacoes/:id" element={<ReviewContent />} />
          <Route path="campanhas" element={<Campaigns />} />
          <Route path="campanhas/:id" element={<CampaignDetail />} />
          <Route path="envios" element={<Shipping />} />
          <Route path="lives" element={<Lives />} />
          <Route path="direitos" element={<Usage />} />
          <Route path="creators" element={<Creators />} />
          <Route path="creators/:id" element={<CreatorDetail />} />
          <Route path="segmentos" element={<Segments />} />
          <Route path="marcas" element={<Brands />} />
          <Route path="marcas/:id" element={<BrandDetail />} />
          <Route path="contratos" element={<Contracts />} />
          <Route path="whatsapp" element={<WhatsAppCentral />} />
          <Route path="engajamento" element={<Engagement />} />
          <Route path="financeiro" element={<Finance />} />
          <Route path="vendas" element={<Sales />} />
          <Route path="resultados" element={<Results />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/agencia" replace />} />
        </Routes></AgencyShell>} />
      )}
      {role === "brand" && (
        <Route path="/marca/*" element={<BrandShell><Routes>
          <Route index element={<BrandHome />} />
          <Route path="pedidos" element={<BrandCampaigns />} />
          <Route path="pedidos/novo" element={<BrandCampaignNew />} />
          <Route path="pedidos/:id" element={<BrandCampaign />} />
          <Route path="aprovar" element={<BrandReviewList />} />
          <Route path="revisar/:id" element={<BrandReview />} />
          <Route path="biblioteca" element={<Library />} />
          <Route path="creators" element={<Showcase />} />
          <Route path="creators/:slug" element={<ShowcaseCreator />} />
          <Route path="resultados" element={<BrandResults />} />
          <Route path="*" element={<Navigate to="/marca" replace />} />
        </Routes></BrandShell>} />
      )}
      {role === "creator" && (
        <Route path="/app/*" element={<CreatorShell><Routes>
          <Route index element={<CreatorHome />} />
          <Route path="oportunidades" element={<Opportunities />} />
          <Route path="oportunidades/:id" element={<Opportunity />} />
          <Route path="ganhos" element={<Earnings />} />
          <Route path="links" element={<Links />} />
          <Route path="missoes" element={<Missions />} />
          <Route path="lives" element={<CreatorLives />} />
          <Route path="perfil" element={<Profile />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes></CreatorShell>} />
      )}
      <Route path="*" element={<Navigate to={me ? homeOf(role) : "/entrar"} replace />} />
    </Routes>
  );
}
