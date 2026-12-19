// Kitepost Ridge tuning: one small mail plane, one archipelago, three jobs in one sortie.
// Units are metres, seconds and knots on the instruments; the world is a few kilometres across.

export const VIEW = { width: 1280, height: 720, fov: 820 };

export const STEP = 1 / 60;

export const PLANE = {
  stallKnots: 46,
  cruiseKnots: 96,
  maxKnots: 148,
  climbRate: 13,
  turnRate: 0.62,
  fuelBurn: 0.32,
};

export const MISSIONS = [
  { id: 'rings', name: 'Ring Courier', brief: 'Thread the five mail rings over the ridge' },
  { id: 'cargo', name: 'Dock Drop', brief: 'Drop the parcel crate on the harbour target' },
  { id: 'landing', name: 'Home Strip', brief: 'Land on runway 36 with gear and flaps down' },
];

export const PALETTE = {
  skyTop: '#4f9fd8',
  skyLow: '#cfe9f4',
  sea: '#1d7fa8',
  seaDeep: '#146586',
  sand: '#e8d29a',
  grass: '#5da653',
  forest: '#2f7a45',
  rock: '#8a7f72',
  snow: '#f4f8fa',
  ink: '#10222e',
  panel: 'rgba(10, 28, 38, 0.82)',
  amber: '#ffb43a',
  cream: '#fff6df',
  red: '#d84a35',
  teal: '#1b8a8f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'kitepost-ridge.best';
