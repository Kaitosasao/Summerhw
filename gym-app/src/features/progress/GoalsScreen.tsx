import { useState } from 'react';
import { setGoals } from '@/data/goals';
import { useGoals } from '@/data/stores';
import { dayKey } from '@/domain/dates';
import { GOAL_DEFAULTS } from '@/domain/defaults';
import { makeGoal, regionGoalType, weeklyTarget } from '@/domain/goals';
import { MUSCLE_NAMES, musclesIn, REGION_NAMES, REGIONS } from '@/domain/muscles';
import type { GoalType, Muscle, Region } from '@/domain/types';
import { attempt, Card, confirm, List, Row, Screen, Section, Select, Tag, toast } from '@/ui';
import { GoalSheet } from './GoalSheet';
import { targetText } from './parts';

const TYPES: GoalType[] = ['hypertrophy', 'strength', 'general', 'rehab'];

export function GoalsScreen() {
  const goals = useGoals();
  const [editing, setEditing] = useState<Muscle | null>(null);

  const setRegion = async (region: Region, type: GoalType) => {
    const muscles = musclesIn(region);
    const custom = muscles.some((m) => {
      const g = goals[m];
      const d = makeGoal(m, g.type, g.startDay);
      return g.setsMin !== d.setsMin || g.setsMax !== d.setsMax || g.repMin !== d.repMin || g.repMax !== d.repMax;
    });
    if (custom) {
      const yes = await confirm({
        title: `Change all of ${REGION_NAMES[region].toLowerCase()}?`,
        body: 'The numbers you set for single muscles here go back to the usual ones for this goal.',
        action: 'Change goal',
      });
      if (!yes) return;
    }
    const today = dayKey();
    await attempt('Couldn’t save the goals.', async () => {
      await setGoals(muscles.map((m) => ({ ...makeGoal(m, type, today), bringUp: type !== 'rehab' && goals[m].bringUp })));
      toast(`${REGION_NAMES[region]}: ${GOAL_DEFAULTS[type].label.toLowerCase()}.`);
    });
  };

  return (
    <Screen title="Goals" back="/progress">
      <p>Every part of your body can have its own goal. Suggestions, rest times and weekly sets follow it.</p>
      {REGIONS.map((region) => {
        const type = regionGoalType(goals, region);
        return (
          <Section key={region} title={REGION_NAMES[region]}>
            <Card>
              <Select<GoalType | 'mixed'>
                label={`Goal for ${REGION_NAMES[region].toLowerCase()}`}
                value={type}
                onChange={(t) => t !== 'mixed' && void setRegion(region, t)}
                options={[...(type === 'mixed' ? [{ value: 'mixed' as const, label: 'Different per muscle' }] : []), ...TYPES.map((t) => ({ value: t, label: GOAL_DEFAULTS[t].label }))]}
              />
            </Card>
            <List>
              {musclesIn(region).map((m) => {
                const g = goals[m];
                const t = weeklyTarget(g);
                return (
                  <Row
                    key={m}
                    title={<>{MUSCLE_NAMES[m]} {g.bringUp && <Tag>Bring up</Tag>}</>}
                    detail={t === null ? 'Your clinician decides' : `${GOAL_DEFAULTS[g.type].short} · ${targetText(t)} sets a week`}
                    onClick={() => setEditing(m)}
                  />
                );
              })}
            </List>
          </Section>
        );
      })}
      {editing && <GoalSheet key={editing} goal={goals[editing]} onClose={() => setEditing(null)} />}
    </Screen>
  );
}
