"use strict";

const StageTwo = (() => {
  const unlockCost = 100;
  const unlockLevel = 15;
  const unlockCount = 3;
  const energyCost = 20;
  const energyInterval = 90_000;
  const exchanges = { gold: 100, apple: 50 };
  const maps = {
    orchard: {
      name: "丰收果园", price: 0, themeId: "orchard", time: 90_000, goal: 6, targets: 3,
      objective: "90 秒内吃到 6 个目标金苹果", first: [3, 1, 30], repeat: 20
    }
  };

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

  function readEnergy(entry, now) {
    if (!entry) return { value: 100, at: now };
    const elapsed = Math.max(0, now - entry.at);
    const gained = Math.floor(elapsed / energyInterval);
    const value = Math.min(100, entry.value + gained);
    return { value, at: value === 100 ? Math.max(entry.at, now) : entry.at + gained * energyInterval };
  }

  function spendEnergy(entry, now) {
    const energy = readEnergy(entry, now);
    return energy.value < energyCost ? null : { ...energy, value: energy.value - energyCost };
  }

  function feed(profile, snakeId, now) {
    if (!profile.unlocked || !profile.energy[snakeId] || profile.energyApples < 1) return null;
    const energy = readEnergy(profile.energy[snakeId], now);
    if (energy.value === 100) return null;
    return {
      ...profile, energyApples: profile.energyApples - 1,
      energy: { ...profile.energy, [snakeId]: { value: 100, at: Math.max(now, energy.at) } }
    };
  }

  function exchange(profile, kind, candy) {
    if (!profile.unlocked || !Object.hasOwn(exchanges, kind) || candy < exchanges[kind]) return null;
    const field = kind === "gold" ? "gold" : "energyApples";
    return { profile: { ...profile, [field]: profile[field] + 1 }, candy: candy - exchanges[kind] };
  }

  function completeChallenge(profile, mapId, snakeId, today) {
    if (!Object.hasOwn(maps, mapId) || !profile.unlocked || !profile.maps[mapId]?.owned) return null;
    const map = maps[mapId];
    const firstClear = !profile.maps[mapId].cleared;
    const [gold, apples, candy] = firstClear ? map.first : [0, 0, map.repeat];
    const newDay = profile.tasks.dailyDate !== today;
    const winningSnakes = { ...profile.tasks.winningSnakes, [snakeId]: true };
    const diverse = !profile.tasks.claimed.diverse && Object.keys(winningSnakes).length >= 3;
    return {
      candy,
      firstClear,
      gold: gold + (diverse ? 2 : 0),
      apples: apples + Number(newDay),
      profile: {
        ...profile,
        gold: profile.gold + gold + (diverse ? 2 : 0),
        energyApples: profile.energyApples + apples + Number(newDay),
        maps: { ...profile.maps, [mapId]: { owned: true, cleared: true } },
        tasks: {
          dailyDate: today,
          winningSnakes,
          claimed: { ...profile.tasks.claimed, ...(diverse ? { diverse: true } : {}) }
        }
      }
    };
  }

  function claimAllSnakes(profile, qualified, total) {
    if (!profile.unlocked || qualified < total || profile.tasks.claimed.allSnakes) return null;
    return {
      ...profile, gold: profile.gold + 5, energyApples: profile.energyApples + 3,
      tasks: { ...profile.tasks, claimed: { ...profile.tasks.claimed, allSnakes: true } }
    };
  }

  return {
    unlockCost, unlockLevel, unlockCount, energyCost, maps, createProfile, normalizeProfile,
    countQualified, unlock, readEnergy, spendEnergy, feed, exchange, completeChallenge, claimAllSnakes
  };
})();
