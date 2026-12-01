import { TodayBackup } from '../backup/TodayBackup';
import { Screen } from './Screen';

export function Today() {
  return (
    <Screen title="Today" kicker="What to grab before you go.">
      <TodayBackup />
    </Screen>
  );
}
