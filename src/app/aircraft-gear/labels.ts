import type { AircraftKind, GearCategory } from '../../logbook';

export const KIND_LABELS: Record<AircraftKind, string> = { fpv: 'FPV', camera: 'Camera' };

export const CATEGORY_LABELS: Record<GearCategory, string> = {
  radio: 'Radio',
  goggles: 'Goggles',
  charger: 'Charger',
  camera: 'Camera',
  'rid-module': 'RID module',
  other: 'Other',
};

/** Group headings on the Aircraft & gear page. */
export const KIND_GROUP_LABELS: Record<AircraftKind, string> = { fpv: 'FPV aircraft', camera: 'Camera aircraft' };
export const CATEGORY_GROUP_LABELS: Record<GearCategory, string> = {
  radio: 'Radios',
  goggles: 'Goggles',
  charger: 'Chargers',
  camera: 'Cameras',
  'rid-module': 'RID modules',
  other: 'Other gear',
};
