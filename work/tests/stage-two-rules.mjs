import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const rules = vm.runInNewContext(
  readFileSync(new URL("../../outputs/stage-two.js", import.meta.url), "utf8") + "\nStageTwo;"
);
const read = (value, at, now) => rules.readEnergy({ value, at }, now);
assert.equal(read(19, 0, 89_999).value, 19);
assert.equal(read(19, 0, 90_000).value, 20);
assert.equal(read(19, 0, 90_001).at, 90_000);
assert.equal(read(0, 0, 1_800_000).value, 20);
assert.equal(read(19, 1000, 0).at, 1000);
assert.equal(read(99, 0, 999_999).at, 999_999);
assert.equal(rules.spendEnergy({ value: 19, at: 0 }, 0), null);
assert.equal(rules.spendEnergy({ value: 20, at: 0 }, 0).value, 0);
const profile = rules.unlock(rules.createProfile(), [{ id: "sprout" }, { id: "fire" }], 3, 100, 0);
assert.equal(rules.feed(profile, "sprout", 0), null);
profile.energy.sprout = { value: 40, at: 0 };
profile.energyApples = 1;
const fed = rules.feed(profile, "sprout", 10);
assert.equal(fed.energyApples, 0);
assert.equal(fed.energy.sprout.value, 100);
assert.equal(fed.energy.fire.at, 0);
assert.equal(rules.exchange(profile, "gold", 99), null);
assert.equal(rules.exchange(profile, "gold", 135).candy, 35);
assert.equal(rules.exchange(profile, "apple", 50).profile.energyApples, 2);
const first = rules.completeChallenge(profile, "orchard", "sprout", "2026-11-29");
assert.equal(first.profile.gold, 3);
assert.equal(first.profile.energyApples, 3);
assert.equal(first.candy, 30);
assert.equal(first.firstClear, true);
const retry = rules.completeChallenge(first.profile, "orchard", "fire", "2026-11-29");
assert.equal(retry.profile.gold, 3);
assert.equal(retry.profile.energyApples, 3);
assert.equal(retry.candy, 20);
const tomorrow = rules.completeChallenge(retry.profile, "orchard", "apple", "2026-11-30");
assert.equal(tomorrow.profile.energyApples, 4);
assert.equal(tomorrow.profile.gold, 5);
assert.equal(rules.claimAllSnakes(tomorrow.profile, 11, 12), null);
const milestone = rules.claimAllSnakes(tomorrow.profile, 12, 12);
assert.equal(milestone.gold, 10);
assert.equal(milestone.energyApples, 7);
assert.equal(rules.claimAllSnakes(milestone, 12, 12), null);
const stone = rules.buyMap(first.profile, "stone");
assert.equal(stone.gold, 0);
assert.equal(rules.buyMap(stone, "stone"), null);
assert.equal(rules.buyMap(stone, "moon"), null);
const stoneClear = rules.completeChallenge(stone, "stone", "sprout", "2026-11-29");
assert.equal(stoneClear.profile.gold, 4);
assert.equal(stoneClear.candy, 45);
const moon = rules.buyMap(stoneClear.profile, "moon");
assert.equal(moon.maps.moon.owned, true);
const walls = rules.mapObstacles("stone");
const excluded = new Set(walls.map(({ x, y }) => `${x},${y}`));
const starting = [[6, 18]];
const found = new Set(starting.map(cell => cell.join(",")));
for (let index = 0; index < starting.length; index++) {
  const [x, y] = starting[index];
  for (const cell of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
    const key = cell.join(",");
    if (cell.some(n => n < 0 || n >= 36) || excluded.has(key) || found.has(key)) continue;
    found.add(key);
    starting.push(cell);
  }
}
assert.equal(found.size + walls.length, 36 * 36, "every open cell is connected to the spawn");
assert.ok(!excluded.has("5,18") && !excluded.has("4,18"));
assert.equal(rules.upgradeSkill(moon, "magnet", "candy", 199), null);
const upgrade = rules.upgradeSkill(moon, "magnet", "candy", 225);
assert.equal(upgrade.candy, 25);
assert.equal(upgrade.profile.skills.magnet, 2);
assert.equal(upgrade.profile.skills.shield, 1);
assert.equal(rules.skills.magnet[2].range, 4);
assert.equal(rules.skills.shield[3].cooldown, 28000);
const maxSkill = rules.upgradeSkill({ ...upgrade.profile, gold: 4 }, "magnet", "gold", 25);
assert.equal(maxSkill.profile.gold, 0);
assert.equal(rules.upgradeSkill(maxSkill.profile, "magnet", "candy", 9999), null);
const snakeIds = ["sprout", "apple", "spark", "berry", "coin", "rainbow", "flower", "cloud", "gem", "candy", "ocean", "fire"];
const allSkins = snakeIds.flatMap(rules.skinsForSnake);
assert.equal(allSkins.length, 24);
assert.equal(new Set(allSkins.map(skin => skin.id)).size, 24);
assert.equal(new Set(allSkins.map(skin => skin.artIndex)).size, 24);
assert.equal(rules.equipSkin(moon, "fire", "fire:score"), null);
assert.equal(rules.buySkin(moon, "fire", "fire:score"), null);
const bought = rules.buySkin({ ...moon, gold: 10 }, "fire", "fire:score");
assert.equal(bought.gold, 6);
assert.equal(rules.buySkin(bought, "fire", "fire:score"), null);
assert.equal(rules.equipSkin(bought, "apple", "fire:score"), null);
const scoreSkin = rules.equipSkin(bought, "fire", "fire:score");
assert.equal(rules.equippedSkin(scoreSkin, "fire").bonus.scoreMultiplier, 1.1);
assert.equal(rules.equippedSkin(scoreSkin, "apple"), null);
const original = rules.equipSkin(scoreSkin, "fire", "");
assert.equal(rules.equippedSkin(original, "fire"), null);
assert.deepEqual(Object.fromEntries(snakeIds.map(id => {
  const [kind, value] = Object.entries(rules.skinsForSnake(id)[1].bonus)[0];
  return [kind, value];
})), {
  safeTurnCharges: 2, goldenSpawnChance: 0.38, sparkBonus: 5, blueberryExtraMs: 1500,
  goldenCandy: 20, rainbowScore: 20, flowerCandy: 15, cloudDurationMultiplier: 1.2,
  gemCandy: 20, candyMultiplier: 1.25, oceanWrapCharges: 2, firePassMax: 2
});
const maze = rules.createStoneMaze();
const layout = rules.stoneMaze;
assert.equal(maze.openGate, 0);
assert.equal(rules.visitStoneMaze(maze, layout.exit, []), false);
assert.equal(rules.visitStoneMaze(maze, layout.keys[1], [layout.gates[0]]), false);
assert.equal(maze.openGate, 2);
assert.deepEqual([...maze.pending], [0]);
assert.equal(rules.visitStoneMaze(maze, layout.keys[1], [layout.gates[0]]), false);
assert.deepEqual([...maze.collected], [1]);
assert.equal(rules.visitStoneMaze(maze, layout.keys[0], [layout.gates[0], layout.gates[2]]), false);
assert.deepEqual([...maze.pending], [0, 2]);
rules.closeEmptyMazeGates(maze, [layout.gates[2]]);
assert.deepEqual([...maze.pending], [2]);
rules.closeEmptyMazeGates(maze, []);
assert.deepEqual([...maze.pending], []);
assert.equal(rules.isMazeGateClosed(maze, layout.gates[0]), true);
assert.equal(rules.isMazeGateClosed(maze, layout.gates[1]), false);
assert.equal(rules.isMazeCellReserved(maze, layout.keys[0]), false);
assert.equal(rules.isMazeCellReserved(maze, layout.keys[2]), true);
assert.equal(rules.visitStoneMaze(maze, layout.keys[2], []), false);
assert.equal(rules.visitStoneMaze(maze, layout.exit, []), true);

const moonTrack = rules.moonTrack;
const degrees = moonTrack.cells.filter(cell => rules.moonNeighbors(cell).length === 3);
assert.equal(degrees.length, 2);
assert.equal(moonTrack.cells.length, 116);
assert.deepEqual(degrees.map(cell => [cell.x, cell.y]).join(";"), "17,7;17,28");
for (const y of [moonTrack.top, moonTrack.bottom]) {
  const exits = new Set();
  for (const choose of [() => 0, () => 0.99]) {
    const apple = rules.planMoonTarget({ x: 16, y, previous: { x: 15, y } }, choose);
    assert.deepEqual([apple.forecast.at.x, apple.forecast.at.y], [17, y]);
    exits.add(`${apple.forecast.exit.x},${apple.forecast.exit.y}`);
    const approach = rules.advanceMoonTarget(apple, () => { throw Error("a locked turn cannot reroll"); });
    assert.equal(approach.next.x, apple.forecast.exit.x);
    assert.equal(approach.next.y, apple.forecast.exit.y);
    assert.equal(approach.forecast, apple.forecast);
    const departed = rules.advanceMoonTarget(approach, choose);
    assert.equal(departed.x, apple.forecast.exit.x);
    assert.equal(departed.y, apple.forecast.exit.y);
    assert.equal(departed.forecast, null);
  }
  assert.equal(exits.size, 2, "both branches can be chosen at each junction");
}
const available = moonTrack.cells.filter(cell => cell.x > 17);
assert.equal(rules.chooseMoonSpawn(0, available), null);
assert.equal(rules.chooseMoonSpawn(1, available).x, 31);

console.log("second stage rule checks passed");
