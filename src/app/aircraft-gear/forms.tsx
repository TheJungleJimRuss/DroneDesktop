import { GEAR_CATEGORIES, AIRCRAFT_KINDS, type AircraftKind, type GearCategory } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { returnTo, type Tab } from '../router';
import { Screen } from '../screens/Screen';
import { useQuery } from '../use-query';
import { AircraftSummary, AircraftTimeline, GearMaintenance } from '../maintenance/Maintenance';
import { PacksThatFit } from '../packs/PacksThatFit';
import { RegistrationRemoteId } from '../papers/RegistrationRemoteId';
import { ItemForm } from './ItemForm';
import { CATEGORY_LABELS, KIND_LABELS } from './labels';

const KIND_CHOICES = AIRCRAFT_KINDS.map((value) => ({ value, label: KIND_LABELS[value] }));
const CATEGORY_CHOICES = GEAR_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] }));

/** Where a form goes when it's done: the screen it was opened from. */
export interface Back {
  tab: Tab;
  rest: string[];
}

const leave = (back: Back) => returnTo(back.tab, ...back.rest);

export function AddAircraft({ back, title = 'Add aircraft' }: { back: Back; title?: string }) {
  const logbook = useLogbook();
  return (
    <ItemForm<AircraftKind>
      title={title}
      kicker="A name and what you fly it for."
      choiceLabel="Kind"
      choices={KIND_CHOICES}
      saveLabel="Add aircraft"
      onSave={async ({ name, choice, note }) => {
        await logbook.addAircraft({ name, kind: choice, note });
        leave(back);
      }}
      onCancel={() => leave(back)}
    />
  );
}

export function AddGear({ back }: { back: Back }) {
  const logbook = useLogbook();
  return (
    <ItemForm<GearCategory>
      title="Add gear"
      kicker="Radios, goggles, chargers and the rest."
      choiceLabel="Category"
      choices={CATEGORY_CHOICES}
      saveLabel="Add gear"
      serialFor="rid-module"
      onSave={async ({ name, choice, note, serial }) => {
        await logbook.addGear({ name, category: choice, note, serial });
        leave(back);
      }}
      onCancel={() => leave(back)}
    />
  );
}

export function EditAircraft({ id, back }: { id: number; back: Back }) {
  const logbook = useLogbook();
  const item = useQuery((l) => l.aircraft(id).then((a) => a ?? null), [id]);
  if (item === undefined) return null;
  if (item === null) return <NotFound />;
  return (
    <ItemForm<AircraftKind>
      key={item.id}
      title={item.name}
      kicker={item.retired ? 'Retired aircraft.' : 'Edit this aircraft.'}
      choiceLabel="Kind"
      choices={KIND_CHOICES}
      above={<AircraftSummary id={id} />}
      initial={{ name: item.name, choice: item.kind, note: item.note }}
      saveLabel="Save"
      onSave={async ({ name, choice, note }) => {
        await logbook.editAircraft(id, { name, kind: choice, note });
        leave(back);
      }}
      onCancel={() => leave(back)}
      manage={{
        retired: item.retired,
        deletable: item.deletable,
        onRetire: (retired) => logbook.setAircraftRetired(id, retired),
        onDelete: async () => {
          await logbook.deleteAircraft(id);
          leave(back);
        },
      }}
    >
      {!item.retired && <RegistrationRemoteId aircraft={item} />}
      {!item.retired && <PacksThatFit aircraftId={id} />}
      <AircraftTimeline id={id} />
    </ItemForm>
  );
}

export function EditGear({ id, back }: { id: number; back: Back }) {
  const logbook = useLogbook();
  const item = useQuery((l) => l.gear(id).then((g) => g ?? null), [id]);
  if (item === undefined) return null;
  if (item === null) return <NotFound />;
  return (
    <ItemForm<GearCategory>
      key={item.id}
      title={item.name}
      kicker={item.retired ? 'Retired gear.' : 'Edit this gear.'}
      choiceLabel="Category"
      choices={CATEGORY_CHOICES}
      initial={{ name: item.name, choice: item.category, note: item.note, serial: item.serial }}
      saveLabel="Save"
      serialFor="rid-module"
      onSave={async ({ name, choice, note, serial }) => {
        await logbook.editGear(id, { name, category: choice, note, serial: choice === 'rid-module' ? (serial ?? '') : undefined });
        leave(back);
      }}
      onCancel={() => leave(back)}
      manage={{
        retired: item.retired,
        deletable: item.deletable,
        onRetire: (retired) => logbook.setGearRetired(id, retired),
        onDelete: async () => {
          await logbook.deleteGear(id);
          leave(back);
        },
      }}
    >
      <GearMaintenance id={id} />
    </ItemForm>
  );
}

function NotFound() {
  return <Screen title="Not found" kicker="This item isn't in the logbook any more." />;
}
