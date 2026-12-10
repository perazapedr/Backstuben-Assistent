import React from 'react';
import { OrderProvider, useOrderContext } from '@client/state/OrderContext';
import { BakeryReglerLab } from './components/BakeryReglerLab';
import { CalculationView } from './components/CalculationView';
import { HeaderBar } from './components/HeaderBar';
import { LegalFooter } from './components/LegalFooter';
import { OfferView } from './components/OfferView';
import { OrderWorkspace } from './components/OrderWorkspace';
import { SettingsView } from './components/SettingsView';
import { StartView } from './components/StartView';

const AppShell: React.FC = () => {
  const { activeTab } = useOrderContext();

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FC] text-[#0B2A5B]">
      <HeaderBar />
      <main className="flex-1 pb-12">
        {activeTab === 'start' && <StartView />}
        {activeTab === 'order' && <OrderWorkspace />}
        {activeTab === 'calculation' && <CalculationView />}
        {activeTab === 'regler' && <BakeryReglerLab />}
        {activeTab === 'offer' && <OfferView />}
        {activeTab === 'settings' && <SettingsView />}
      </main>
      <LegalFooter />
    </div>
  );
};

export function App() {
  return (
    <OrderProvider>
      <AppShell />
    </OrderProvider>
  );
}

export default App;
