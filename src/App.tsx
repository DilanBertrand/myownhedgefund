import { TopBar } from './components/TopBar';
import { TickerTape } from './components/TickerTape';
import { Workspace } from './components/Workspace';
import { Footer } from './components/Footer';
import { Welcome } from './components/Welcome';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  return (
    <div className="h-full flex flex-col">
      <TopBar />
      <ErrorBoundary label="ticker tape"><TickerTape /></ErrorBoundary>
      <Welcome />
      <main className="flex-1 min-h-0 relative">
        <Workspace />
      </main>
      <Footer />
    </div>
  );
}
