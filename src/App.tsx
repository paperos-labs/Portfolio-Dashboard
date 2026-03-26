import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { api } from './store/api';
import type { MeResponse } from './types';
import AppLayout from './components/layout/AppLayout';
import PortfolioList from './pages/PortfolioList';
import PortfolioDetail from './pages/PortfolioDetail';
import RelationshipMap from './pages/RelationshipMap';
import ComplianceMonitor from './pages/ComplianceMonitor';
import NotFound from './pages/NotFound';

export default function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.me()
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <p className="text-muted-foreground text-sm">Loading…</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Toaster richColors position="top-right" />
      <Routes>
        <Route element={<AppLayout me={me} />}>
          <Route index element={<PortfolioList />} />
          <Route path="portfolios/:portfolioId" element={<PortfolioDetail />} />
          <Route path="portfolios/:portfolioId/relationships" element={<RelationshipMap />} />
          <Route path="portfolios/:portfolioId/compliance" element={<ComplianceMonitor />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
