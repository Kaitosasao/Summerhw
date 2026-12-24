import { ChevronUp } from 'lucide-react';
import type { Workout } from '@/domain/types';
import { formatClock } from '@/domain/units';
import { useNow } from '@/ui/hooks';
import { Link } from './router';
import styles from './ResumeBar.module.css';

/** Sits above the tabs while a workout is running, to get back to it. */
export function ResumeBar({ workout }: { workout: Workout }) {
  const now = useNow(500);
  const rest = workout.rest ? Math.ceil((workout.rest.endsAt - now) / 1000) : 0;
  const elapsed = formatClock(Math.max(0, Math.floor((now - workout.startedAt) / 1000)));
  return (
    <Link to="/workout" className={styles.bar} aria-label={`Back to ${workout.name}`}>
      <span className={styles.text}>
        <span className={styles.name}>{workout.name}</span>
        <span className={styles.status}>{rest > 0 ? 'Resting' : 'In progress'}</span>
      </span>
      <span className={`display num ${styles.time}`}>{rest > 0 ? formatClock(rest) : elapsed}</span>
      <ChevronUp size={22} aria-hidden />
    </Link>
  );
}
