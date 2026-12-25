import { Camera, HeartPulse, Ruler, ShieldPlus } from 'lucide-react';
import { useState } from 'react';
import { Sparkline } from '@/charts';
import { useMeasurements, usePhotos, usePlans, useSettings } from '@/data/stores';
import { addDays, formatDay, relativeDay } from '@/domain/dates';
import { allSeries, readingsOf, seriesName } from '@/domain/measurements';
import { rollingAverage } from '@/domain/trend';
import { formatMeasurement } from '@/domain/units';
import { Button, Card, Link, LinkButton, List, Row, Screen, Section, SectionLink, useToday } from '@/ui';
import styles from './Body.module.css';
import { MeasureSheet } from './MeasureSheet';
import { ANGLE_NAMES, Thumb } from './photoParts';
import { WeightCard } from './WeightCard';

export function BodyScreen() {
  const measurements = useMeasurements();
  const photos = usePhotos();
  const plans = usePlans();
  const { units, rehabEnabled } = useSettings();
  const today = useToday();
  const [adding, setAdding] = useState(false);
  if (!measurements || !photos) return <Screen title="Body"><span /></Screen>;
  const active = plans.find((p) => p.status === 'active');
  const logged = allSeries(measurements)
    .filter((s) => s !== 'weight')
    .map((s) => ({ id: s, readings: readingsOf(measurements, s) }))
    .filter((s) => s.readings.length > 0);

  return (
    <Screen title="Body">
      {rehabEnabled && (
        <List>
          <Row
            to="/rehab"
            icon={<ShieldPlus size={20} />}
            title="Rehab"
            detail={active ? active.injury : 'Your plan, limits, check-ins and milestones'}
          />
        </List>
      )}
      <WeightCard />
      <Section title="Photos" action={photos.length > 0 && <SectionLink to="/body/photos">All photos</SectionLink>}>
        {photos.length === 0 ? (
          <Card>
            <p>Take one from the front, side and back every few weeks, in the same light and spot. They stay on this phone and never go to your photo library or anyone else.</p>
            <LinkButton to="/body/photos" icon={<Camera size={18} aria-hidden />}>Add photos</LinkButton>
          </Card>
        ) : (
          <div className={styles.grid}>
            {photos.slice(0, 3).map((p) => (
              <Link key={p.id} to={`/body/photos/${p.id}`} className={styles.thumb} aria-label={`${ANGLE_NAMES[p.angle]}, ${formatDay(p.day, 'long')}`}>
                <Thumb photo={p} />
                <span className={styles.tag}>{formatDay(p.day, 'short')}</span>
              </Link>
            ))}
          </div>
        )}
      </Section>
      <Section title="Tape measure">
        {logged.length === 0 ? (
          <Card>
            <p>Measure arms, chest, waist and legs once every few weeks. The app uses it, with your goals, to work out which muscles need more.</p>
          </Card>
        ) : (
          <List>
            {logged.map(({ id, readings }) => {
              const latest = readings[0] as (typeof readings)[number];
              const before = readings.find((r) => r.day <= addDays(latest.day, -56)) ?? readings.at(-1);
              const show = (v: number) => formatMeasurement(v, latest.kind, units);
              const change = before && before.id !== latest.id ? latest.value - before.value : null;
              const flat = change === null || show(Math.abs(change)) === show(0);
              return (
                <Row
                  key={id}
                  to={`/body/measurements/${encodeURIComponent(id)}`}
                  title={seriesName(id)}
                  detail={
                    change === null || !before
                      ? relativeDay(latest.day, today)
                      : flat ? `Same since ${formatDay(before.day, 'short')}` : `${change > 0 ? 'Up' : 'Down'} ${show(Math.abs(change))} since ${formatDay(before.day, 'short')}`
                  }
                  value={show(latest.value)}
                  trailing={readings.length > 1 && <Sparkline width={56} values={rollingAverage(readings).map((p) => p.value)} label={`${seriesName(id)} over time`} />}
                  noChevron
                />
              );
            })}
          </List>
        )}
        <Button full icon={<Ruler size={18} aria-hidden />} onClick={() => setAdding(true)}>Measure now</Button>
      </Section>
      <List>
        <Row to="/health" icon={<HeartPulse size={20} />} title="Health" detail="Sleep, HRV and resting heart rate" />
      </List>
      {adding && <MeasureSheet onClose={() => setAdding(false)} />}
    </Screen>
  );
}
