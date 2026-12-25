import { NavLink } from 'react-router-dom';
import { IconHome, IconWine, IconHistory, IconScan, IconSettings } from './Icons';

const tabs = [
  { to: '/', label: 'Oversikt', Icon: IconHome },
  { to: '/viner', label: 'Viner', Icon: IconWine },
  { to: '/historikk', label: 'Historikk', Icon: IconHistory },
  { to: '/skann', label: 'Skann', Icon: IconScan },
  { to: '/innstillinger', label: 'Innst.', Icon: IconSettings },
];

export default function BottomNav() {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-stone-800 bg-stone-900/95 backdrop-blur"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-lg">
        {tabs.map(({ to, label, Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-wine-light' : 'text-stone-500'
                }`
              }
            >
              <Icon className="h-6 w-6" />
              <span>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}