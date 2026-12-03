// Dream11 football points. Values were gathered from search results quoting dream11.com/games/point-system
// and dream11.com/fantasy-football in Dec 2026; those pages could not be opened directly from the build machine.
// CHECK AGAINST THE DREAM11 APP BEFORE SUBMITTING. The UI labels everything "approx." Captain multipliers are ignored.
export const FANTASY = {
  startingXI: 4,
  substitute: 2,
  goal: { FWD: 40, MID: 50, DEF: 60, GK: 60 },
  assist: 20,
  shotOnTarget: 6,
  chanceCreated: 3,
  tackleWon: 4,
  interceptionWon: 4,
  save: 6,
  penaltySave: 50,
  cleanSheet: 20,
  goalConceded: -2,
  yellow: -4,
  red: -10,
  ownGoal: -8,
  penaltyMiss: -20,
} as const;
