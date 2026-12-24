import { ClipboardList, History, House, PersonStanding, TrendingUp } from 'lucide-react';
import { cx } from '@/ui/cx';
import { Link } from './router';
import { TABS } from './tabs';
import styles from './TabBar.module.css';

const ICONS = {
  today: House,
  routines: ClipboardList,
  history: History,
  progress: TrendingUp,
  body: PersonStanding,
} as const;

export function TabBar({ path }: { path: string }) {
  const section = path.split('/')[1] ?? '';
  return (
    <nav className={styles.bar} aria-label="Main">
      {TABS.map((tab) => {
        const Icon = ICONS[tab.id];
        const here = (tab.sections as readonly string[]).includes(section);
        return (
          <Link
            key={tab.id}
            to={tab.to}
            className={cx(styles.tab, here && styles.here)}
            aria-current={here ? 'page' : undefined}
            // Going to another tab adds a step to go back to. Tapping the same tab doesn't.
            replace={path === tab.to}
          >
            <Icon size={24} strokeWidth={here ? 2.4 : 1.9} aria-hidden />
            <span>{tab.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
