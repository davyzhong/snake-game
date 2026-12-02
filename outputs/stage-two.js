"use strict";

const StageTwo = (() => {
  const unlockCost = 100;
  const unlockLevel = 8;
  const unlockCount = 1;
  const milestoneLevel = 15;
  const energyCost = 20;
  const energyInterval = 90_000;
  const exchanges = { gold: 100, apple: 50 };
  const maps = {
    orchard: {
      name: "丰收果园", price: 0, themeId: "orchard", time: 120_000, goal: 6, targets: 3,
      depotMinDistance: 8,
      objective: "120 秒内把 6 个目标金苹果交回中央货箱，搬得越多蛇身越长", first: [3, 1, 30], repeat: 20
    },
    stone: {
      name: "石墙迷宫", price: 3, themeId: "orchard", time: 120_000, goal: 3, targets: 0,
      objective: "120 秒内收齐三颗钥匙果，再抵达出口", first: [4, 1, 45], repeat: 30
    },
    moon: {
      name: "月夜追果", price: 4, themeId: "moonlit", time: 90_000, goal: 4, targets: 1, moveEvery: 2_000,
      objective: "90 秒内截获 4 个每 2 秒移动一次的金苹果", first: [5, 2, 60], repeat: 40
    }
  };

  const skills = {
    magnet: {
      1: { range: 3, duration: 4_000, cooldown: 25_000 },
      2: { range: 4, duration: 5_000, cooldown: 23_000 },
      3: { range: 5, duration: 6_000, cooldown: 20_000 }
    },
    shield: {
      1: { duration: 3_000, cooldown: 35_000 },
      2: { duration: 4_000, cooldown: 32_000 },
      3: { duration: 5_000, cooldown: 28_000 }
    }
  };
  const skillCosts = { 2: { candy: 200, gold: 2 }, 3: { candy: 400, gold: 4 } };

  const stoneMaze = {
    spawn: [{ x: 6, y: 18 }, { x: 5, y: 18 }, { x: 4, y: 18 }],
    walls: { columns: [10, 18, 27], start: 4, end: 31, edgeWidth: 3 },
    gates: [{ x: 10, y: 10 }, { x: 10, y: 15 }, { x: 18, y: 21 }, { x: 27, y: 27 }],
    keys: [{ x: 14, y: 11 }, { x: 22, y: 22 }, { x: 31, y: 27 }],
    exit: { x: 32, y: 8 }
  };

  const moonTrack = {
    left: 4, middle: 17, right: 31, top: 7, bottom: 28,
    starts: [{ x: 4, y: 17 }, { x: 31, y: 18 }]
  };
  const moonCells = [];
  for (let x = moonTrack.left; x <= moonTrack.right; x++) {
    moonCells.push({ x, y: moonTrack.top }, { x, y: moonTrack.bottom });
  }
  for (let y = moonTrack.top + 1; y < moonTrack.bottom; y++) {
    for (const x of [moonTrack.left, moonTrack.middle, moonTrack.right]) moonCells.push({ x, y });
  }
  moonTrack.cells = moonCells;
  const moonCellKeys = new Set(moonCells.map(({ x, y }) => `${x},${y}`));

  function isMoonTrackCell({ x, y }) {
    return moonCellKeys.has(`${x},${y}`);
  }

  function moonNeighbors({ x, y }) {
    return [{ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 }].filter(isMoonTrackCell);
  }

  function moonNext(cell, previous, random) {
    const options = moonNeighbors(cell).filter(next => !previous || !sameCell(next, previous));
    if (options.length <= 1) return options[0] || null;
    return options[Math.floor(random() * options.length)];
  }

  function planMoonTarget(target, random = Math.random) {
    if (target.forecast && sameCell(target, target.forecast.at)) {
      return { ...target, next: target.forecast.exit };
    }
    const next = moonNext(target, target.previous, random);
    const forecast = next && moonNeighbors(next).length === 3
      ? { at: next, exit: moonNext(next, target, random) }
      : null;
    return { ...target, next, forecast };
  }

  function advanceMoonTarget(target, random = Math.random) {
    if (!target.next) return target;
    return planMoonTarget({ ...target, ...target.next, previous: { x: target.x, y: target.y } }, random);
  }

  function chooseMoonSpawn(side, available) {
    const start = moonTrack.starts[side];
    let nearest = null;
    let distance = Infinity;
    for (const cell of available) {
      if (!isMoonTrackCell(cell) || (side === 0 ? cell.x >= moonTrack.middle : cell.x <= moonTrack.middle)) continue;
      const gap = Math.abs(cell.x - start.x) + Math.abs(cell.y - start.y);
      if (gap < distance) {
        distance = gap;
        nearest = cell;
      }
    }
    return nearest;
  }

  function sameCell(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function mapObstacles(mapId) {
    if (mapId !== "stone") return [];
    const { columns, start, end } = stoneMaze.walls;
    return columns.flatMap(x => Array.from({ length: end - start + 1 }, (_, row) => ({ x, y: row + start })))
      .filter(cell => !stoneMaze.gates.some(gate => sameCell(cell, gate)));
  }

  function createStoneMaze() {
    return { openGate: 0, pending: new Set(), collected: new Set() };
  }

  function closeEmptyMazeGates(maze, body) {
    for (const index of maze.pending) {
      if (!body.some(part => sameCell(part, stoneMaze.gates[index]))) maze.pending.delete(index);
    }
  }

  function visitStoneMaze(maze, head, body) {
    const index = stoneMaze.keys.findIndex(cell => sameCell(cell, head));
    if (index >= 0 && !maze.collected.has(index)) {
      maze.collected.add(index);
      maze.pending.add(maze.openGate);
      maze.openGate = index + 1;
    }
    closeEmptyMazeGates(maze, body);
    return maze.collected.size === stoneMaze.keys.length && sameCell(head, stoneMaze.exit);
  }

  function isMazeGateClosed(maze, cell) {
    const index = stoneMaze.gates.findIndex(gate => sameCell(cell, gate));
    return index >= 0 && maze.openGate !== index && !maze.pending.has(index);
  }

  function isMazeCellReserved(maze, cell) {
    return sameCell(cell, stoneMaze.exit) || stoneMaze.gates.some(gate => sameCell(gate, cell)) ||
      stoneMaze.keys.some((key, index) => !maze.collected.has(index) && sameCell(key, cell));
  }

  function buyMap(profile, mapId) {
    if (!profile.unlocked || !Object.hasOwn(maps, mapId) || profile.maps[mapId]?.owned) return null;
    const map = maps[mapId];
    if (profile.gold < map.price) return null;
    return {
      ...profile, gold: profile.gold - map.price,
      maps: { ...profile.maps, [mapId]: { owned: true, cleared: false } }
    };
  }

  function upgradeSkill(profile, id, currency, candy) {
    if (!profile.unlocked || !Object.hasOwn(skills, id)) return null;
    const level = profile.skills[id] + 1;
    const cost = skillCosts[level]?.[currency];
    if ((currency !== "gold" && currency !== "candy") || !cost) return null;
    if ((currency === "gold" ? profile.gold : candy) < cost) return null;
    return {
      candy: candy - (currency === "candy" ? cost : 0),
      profile: {
        ...profile, gold: profile.gold - (currency === "gold" ? cost : 0),
        skills: { ...profile.skills, [id]: level }
      }
    };
  }

  const snakeSkins = {
    sprout: ["翡翠急救", "每局自动救场 2 次", { safeTurnCharges: 2 }, "#55ddac"],
    apple: ["琥珀丰收", "金苹果追加概率提高到 38%", { goldenSpawnChance: 0.38 }, "#ffc754"],
    spark: ["霓虹连击", "触发连击天赋额外加 5 分", { sparkBonus: 5 }, "#67b9ff"],
    berry: ["冰晶慢拍", "蓝苹果的慢动作再延长 1.5 秒", { blueberryExtraMs: 1_500 }, "#a5d7ff"],
    coin: ["鎏金赏金", "金苹果额外发放的糖豆提升到 20", { goldenCandy: 20 }, "#ffe276"],
    rainbow: ["虹彩好运", "蓝、紫苹果的天赋额外分提升到 20", { rainbowScore: 20 }, "#f3a9ff"],
    flower: ["蔷薇糖罐", "糖果道具天赋额外发放 15 糖豆", { flowerCandy: 15 }, "#ff9fbd"],
    cloud: ["暮霞时光", "原有慢动作持续时间增加 20%", { cloudDurationMultiplier: 1.2 }, "#e6c5ff"],
    gem: ["紫晶鉴定", "藤蔓礼盒天赋额外发放 20 糖豆", { gemCandy: 20 }, "#c79aff"],
    candy: ["焦糖存钱罐", "糖豆天赋倍率提高到 1.25", { candyMultiplier: 1.25 }, "#ffac78"],
    ocean: ["潮汐回环", "每局可安全穿越棋盘外边界 2 次", { oceanWrapCharges: 2 }, "#6ce6ed"],
    fire: ["星火穿行", "每个金苹果加 1 次穿身，可存 2 次", { firePassMax: 2 }, "#ff8769"]
  };

  const skinCatalog = Object.fromEntries(Object.entries(snakeSkins).map(([snakeId, data], index) => {
    const [name, description, bonus, color] = data;
    return [snakeId, [
      { id: `${snakeId}:score`, name: "星纹计分", description: "苹果得分提高 10%", price: 4,
        bonus: { scoreMultiplier: 1.1 }, color, artIndex: index * 2 },
      { id: `${snakeId}:talent`, name, description, price: 6, bonus, color, artIndex: index * 2 + 1 }
    ]];
  }));

  function skinsForSnake(snakeId) {
    return Object.hasOwn(skinCatalog, snakeId) ? skinCatalog[snakeId] : [];
  }

  function buySkin(profile, snakeId, id) {
    const skin = skinsForSnake(snakeId).find(option => option.id === id);
    if (!profile.unlocked || !skin || profile.skins.owned[id] || profile.gold < skin.price) return null;
    return {
      ...profile, gold: profile.gold - skin.price,
      skins: { ...profile.skins, owned: { ...profile.skins.owned, [id]: true } }
    };
  }

  function equipSkin(profile, snakeId, id) {
    const skins = skinsForSnake(snakeId);
    if (!skins.length || (id && (!profile.skins.owned[id] || !skins.some(skin => skin.id === id)))) return null;
    if ((profile.skins.equipped[snakeId] || "") === id) return null;
    return { ...profile, skins: { ...profile.skins, equipped: { ...profile.skins.equipped, [snakeId]: id } } };
  }

  function equippedSkin(profile, snakeId) {
    const id = profile?.skins.equipped[snakeId];
    return id && profile.skins.owned[id] ? skinsForSnake(snakeId).find(skin => skin.id === id) || null : null;
  }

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

  function countQualified(snakeTypes, progress, getLevel, minimumLevel) {
    return snakeTypes.filter(({ id }) => getLevel(Number(progress[id] || 0)) >= minimumLevel).length;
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
    unlockCost, unlockLevel, unlockCount, milestoneLevel, energyCost, maps, createProfile, normalizeProfile,
    countQualified, unlock, readEnergy, spendEnergy, feed, exchange, completeChallenge, claimAllSnakes,
    moonTrack, isMoonTrackCell, moonNeighbors, planMoonTarget, advanceMoonTarget, chooseMoonSpawn,
    mapObstacles, stoneMaze, createStoneMaze, visitStoneMaze, closeEmptyMazeGates, isMazeGateClosed, isMazeCellReserved, buyMap, skills, skillCosts, upgradeSkill, skinsForSnake, buySkin, equipSkin, equippedSkin
  };
})();
