import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { DailyView } from './components/DailyView';
import { WeeklyOverview } from './components/WeeklyOverview';
import { WeeklyCheckInView } from './components/WeeklyCheckInView';
import { MmrSettingsView } from './components/MmrSettingsView';
import { HabitManagerView } from './components/HabitManagerView';
import { HabitAnalyticsView } from './components/HabitAnalyticsView';

const ActiveScreen: React.FC = () => {
  const { activeTab, drilldownHabitId } = useApp();

  if (drilldownHabitId) {
    return <HabitAnalyticsView habitId={drilldownHabitId} />;
  }

  switch (activeTab) {
    case 'daily':
      return <DailyView />;
    case 'weekly':
      return <WeeklyOverview />;
    case 'checkin':
      return <WeeklyCheckInView />;
    case 'mmr':
      return <MmrSettingsView />;
    case 'manage':
      return <HabitManagerView />;
  }
};

export function App() {
  return (
    <AppProvider>
      <Layout>
        <ActiveScreen />
      </Layout>
    </AppProvider>
  );
}

export default App;
