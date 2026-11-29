"use strict";

const StageTwo = (() => {
  const unlockCost = 100;
  const unlockLevel = 15;
  const unlockCount = 3;

  function createProfile() {
    return {
      unlocked: false,
      gold: 0,
      energyApples: 0,
      energy: {},
      maps: {},
      tasks: { dailyDate: "", claimed: {}, winningSnakes: {} },
      skills: { magnet: 1, shield: 1 },
      skins: { owned: {}, equipped: {} }
    };
  }

  function normalizeProfile(profile) {
    const defaults = createProfile();
    return {
      ...defaults,
      ...profile,
      energy: { ...profile?.energy },
      maps: { ...profile?.maps },
      tasks: {
        ...defaults.tasks,
        ...profile?.tasks,
        claimed: { ...profile?.tasks?.claimed },
        winningSnakes: { ...profile?.tasks?.winningSnakes }
      },
      skills: { ...defaults.skills, ...profile?.skills },
      skins: {
        owned: { ...profile?.skins?.owned },
        equipped: { ...profile?.skins?.equipped }
      }
    };
  }

  function countQualified(snakeTypes, progress, getLevel) {
    return snakeTypes.filter(({ id }) => getLevel(Number(progress[id] || 0)) >= unlockLevel).length;
  }

  function unlock(profile, snakeTypes, qualified, candy, now) {
    if (profile.unlocked || qualified < unlockCount || candy < unlockCost) return null;
    return {
      ...profile,
      unlocked: true,
      maps: { ...profile.maps, orchard: { owned: true, cleared: false } },
      energy: Object.fromEntries(snakeTypes.map(({ id }) => [id, { value: 100, at: now }]))
    };
  }

  return { unlockCost, unlockLevel, unlockCount, createProfile, normalizeProfile, countQualified, unlock };
})();
