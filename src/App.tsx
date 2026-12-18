import { TopBar } from './components/TopBar';
import { OfflineBanner } from './components/OfflineCard';
import { TickerTape } from './components/TickerTape';
import { Workspace } from './components/Workspace';
import { Footer } from './components/Footer';
import { Welcome } from './components/Welcome';
import { Home } from './components/home/Home';
import { useSettings } from './store/settings';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  const view = useSettings((s) => s.view);
  return (
    <div className="h-full flex flex-col">
      <TopBar />
      <OfflineBanner />
      <ErrorBoundary label="ticker tape"><TickerTape /></ErrorBoundary>
      {view === 'pro' && <Welcome />}
      <main className="flex-1 min-h-0 relative">
        {view === 'home' ? <ErrorBoundary label="home"><Home /></ErrorBoundary> : <Workspace />}
      </main>
      <Footer />
    </div>
  );
}
