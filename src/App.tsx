import { HashRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import WineList from './pages/WineList';
import History from './pages/History';
import WineForm from './pages/WineForm';
import WineDetail from './pages/WineDetail';
import Scanner from './pages/Scanner';
import Settings from './pages/Settings';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="viner" element={<WineList />} />
          <Route path="historikk" element={<History />} />
          <Route path="vin/ny" element={<WineForm />} />
          <Route path="vin/:id" element={<WineDetail />} />
          <Route path="vin/:id/rediger" element={<WineForm />} />
          <Route path="skann" element={<Scanner />} />
          <Route path="innstillinger" element={<Settings />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}