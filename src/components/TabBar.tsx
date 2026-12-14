import { NavLink } from 'react-router-dom';
import { HomeIcon, ImportIcon, SettingsIcon, StatsIcon } from './Icons';

const tabs = [
  { to: '/', label: 'الرئيسية', Icon: HomeIcon, end: true },
  { to: '/stats', label: 'الإحصائيات', Icon: StatsIcon, end: false },
  { to: '/import', label: 'استيراد', Icon: ImportIcon, end: false },
  { to: '/settings', label: 'الإعدادات', Icon: SettingsIcon, end: false },
];

/** Bottom navigation bar. */
export function TabBar() {
  return (
    <nav className="tabbar" aria-label="التنقل الرئيسي">
      {tabs.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <Icon />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
