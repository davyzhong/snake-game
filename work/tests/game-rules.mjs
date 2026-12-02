import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

class FakeElement {
  constructor() {
    this.style = {};
    this.dataset = {};
    this.hidden = false;
    this.disabled = false;
    this.textContent = "";
    this.className = "";
    this.children = [];
    this.classList = { toggle: () => false };
  }

  addEventListener() {}
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.children.push(child); return child; }
  insertBefore(child) { this.children.push(child); return child; }
  setAttribute() {}
  remove() {}
  focus() {}
  querySelector() { return new FakeElement(); }
  querySelectorAll() { return []; }
}

function createGameHarness(savedPlayers, random = Math.random) {
  const html = readFileSync(new URL("../../outputs/snake-game.html", import.meta.url), "utf8");
  const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1];
  assert.ok(script, "game script should be present");

  const elements = new Map();
  const get = key => {
    if (!elements.has(key)) elements.set(key, new FakeElement());
    return elements.get(key);
  };
  const snakeButtons = ["sprout", "apple", "spark", "berry", "coin", "rainbow", "flower", "cloud", "gem", "candy", "ocean", "fire"].map(id => {
    const button = new FakeElement();
    button.dataset.snake = id;
    return button;
  });
  const controls = ["up", "down", "left", "right"].map(dir => {
    const button = new FakeElement();
    button.dataset.dir = dir;
    return button;
  });
  const previewContext = () => ({
    save() {}, restore() {}, fillRect() {}, fillText() {}, beginPath() {}, arc() {}, fill() {}, strokeRect() {}
  });
  get("#stoneMazePreview").getContext = previewContext;
  get("#moonTrackPreview").getContext = previewContext;
  const canvas = get("#board");
  canvas.width = 1800;
  canvas.height = 1800;
  canvas.getContext = () => ({});

  let clock = 0;
  const storage = new Map();
  if (savedPlayers) storage.set("snake-players", JSON.stringify(savedPlayers));
  const document = {
    body: new FakeElement(),
    visibilityState: "visible",
    addEventListener() {},
    createElement() {
      const element = new FakeElement();
      element.getContext = () => ({});
      return element;
    },
    querySelector(selector) {
      if (selector.startsWith("[data-level-for=") || selector.startsWith("[data-xp-for=")) return get(selector);
      if (selector === ".stat-art-snake") return get(selector);
      return get(selector);
    },
    querySelectorAll(selector) {
      if (selector === ".snake-option") return snakeButtons;
      if (selector === ".control") return controls;
      return [];
    }
  };
  const context = {
    __SNAKE_TEST__: true,
    console,
    document,
    window: { confirm: () => true },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key)
    },
    performance: { now: () => clock },
    requestAnimationFrame: () => 1,
    Image: class { constructor() { this.complete = false; this.naturalWidth = 0; } },
    Date,
    Math: Object.assign(Object.create(Math), { random }),
    Object,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    RegExp,
    setTimeout,
    clearTimeout
  };
  context.globalThis = context;
  vm.createContext(context);
  const stageScript = readFileSync(new URL("../../outputs/stage-two.js", import.meta.url), "utf8");
  vm.runInContext(stageScript, context, { filename: "stage-two.js" });
  vm.runInContext(script, context, { filename: "snake-game.html" });
  return { api: context.__snakeTestApi, document, storage, setClock: value => { clock = value; } };
}

const { api, document, storage, setClock } = createGameHarness();
assert.ok(api, "game should expose its real rule API to the test harness");

api.state.players.p2 = api.newDefaultPlayer("p2", "玩家2", "🐼");
api.state.phase = "playing";
assert.equal(api.switchPlayer("p2"), false, "players cannot switch during a round");
assert.equal(api.state.activePlayerId, "p1", "active player remains stable during a round");
assert.equal(api.chooseSnake("fire"), false, "snake choice cannot change during a round");

api.state.phase = "gameover";
api.state.pendingChest = { id: 7, candy: 42, score: 100, claimed: false };
api.savePendingChest();
assert.equal(JSON.parse(storage.get("snake-players")).players.p1.pendingChest.candy, 42, "unclaimed chest persists in player storage");
api.state.pendingChest = null;
api.applyPlayerToState("p1");
assert.equal(api.state.pendingChest.candy, 42, "pending chest restores from player storage");
api.state.selectedSnakeType = api.CONFIG.snakeTypes.find(type => type.id === "candy");
api.state.coins = 0;
api.claimRoundChest();
assert.equal(api.state.coins, 42, "a saved chest pays its locked amount without a second candy bonus");

api.state.phase = "playing";
api.resetRoundStats();
api.state.timing.gameNow = 0;
api.advanceGameClock(1_000);
assert.equal(api.getGameNow(), 1_000, "game clock keeps accurate active time even on a slow frame");
api.state.phase = "paused";
api.advanceGameClock(30_000);
assert.equal(api.getGameNow(), 1_000, "paused time does not advance gameplay time");
api.state.phase = "playing";
api.applyShopItem("magnet");
const magnetUntil = api.state.powerups.magnetUntil;
api.state.phase = "paused";
api.advanceGameClock(30_000);
assert.equal(api.state.powerups.magnetUntil, magnetUntil, "paused time does not consume magnet duration");

api.state.phase = "playing";
document.visibilityState = "hidden";
assert.equal(api.handleVisibilityChange(), undefined, "visibility handler may pause without returning a value");
assert.equal(api.state.phase, "paused", "hiding the page automatically pauses an active round");
document.visibilityState = "visible";

api.state.selectedSnakeType = api.CONFIG.snakeTypes.find(type => type.id === "ocean");
api.state.phase = "playing";
api.state.talent.oceanWrapCharges = 1;
api.state.snake.body = [{ x: 0, y: 10 }, { x: 1, y: 10 }, { x: 2, y: 10 }];
api.state.snake.direction = { x: -1, y: 0 };
api.state.snake.nextDirection = { x: -1, y: 0 };
api.state.apples = [];
api.state.boardPowerups = [];
api.state.goldenRunner = null;
api.state.mysteryChest = null;
api.state.boss = null;
setClock(1000);
api.step(1000);
assert.equal(api.state.snake.body[0].x, api.CONFIG.cells - 1, "ocean snake wraps once at a wall");
assert.equal(api.state.talent.oceanWrapCharges, 0, "ocean wrap is consumed after use");

api.state.selectedSnakeType = api.CONFIG.snakeTypes.find(type => type.id === "candy");
api.state.coins = 0;
assert.equal(api.addCandyPoints(20), 24, "candy snake receives its 20 percent candy bonus");

const legacyChest = { id: 9, candy: 42, score: 100, claimed: false };
const oldPlayer = id => ({
  id, name: id, avatar: "🐍", best: 120, coins: 99, roundHistory: [],
  progress: { sprout: 10400, apple: 10400, fire: 10399 },
  pendingShopItems: { shield: 1 }, pendingChest: legacyChest
});
const oldSave = { version: 1, activeId: "p1", players: { p1: oldPlayer("p1"), p2: oldPlayer("p2") } };
const stageHarness = createGameHarness(oldSave);
const stage = stageHarness.api;
assert.equal(stage.state.players.p1.stageTwo.unlocked, false, "an old save starts in the first stage");
assert.equal(stage.state.stage, 1);
assert.equal(stage.state.pendingChest.candy, 42);
assert.equal(stage.state.pendingShopItems.shield, 1);
stage.state.coins = 100;
stage.state.progress.fire = 10400;
stage.state.coins = 99;
assert.equal(stage.unlockStageTwo(), false, "99 candies are insufficient");
stage.state.coins = 100;
assert.equal(stage.unlockStageTwo(), true);
assert.equal(stage.state.coins, 0);
assert.equal(stage.state.players.p1.stageTwo.maps.orchard.owned, true);
assert.equal(stage.unlockStageTwo(), false);
const reopened = createGameHarness(JSON.parse(stageHarness.storage.get("snake-players"))).api;
assert.equal(reopened.state.players.p1.stageTwo.unlocked, true);
assert.equal(reopened.state.coins, 0);
assert.equal(reopened.state.progress.fire, 10400);
assert.equal(reopened.state.pendingChest.candy, 42);
assert.equal(reopened.state.pendingShopItems.shield, 1);
assert.equal(reopened.unlockStageTwo(), false);
reopened.switchPlayer("p2");
assert.equal(reopened.state.players.p2.stageTwo.unlocked, false);
assert.equal(reopened.state.coins, 99);

const unlockProfile = oldPlayer("p1");
unlockProfile.coins = 100;
unlockProfile.progress = { sprout: 2699, apple: 2400 };
const threshold = createGameHarness({ version: 1, activeId: "p1", players: { p1: unlockProfile } }).api;
assert.equal(threshold.unlockStageTwo(), false, "combined experience cannot replace one level-eight snake");
threshold.state.progress.sprout = 2700;
threshold.state.coins = 99;
assert.equal(threshold.unlockStageTwo(), false);
threshold.state.coins = 100;
assert.equal(threshold.unlockStageTwo(), true, "one snake at exactly level eight qualifies");
assert.equal(threshold.state.coins, 0);
assert.equal(threshold.unlockStageTwo(), false);
assert.equal(threshold.selectStage(2), true);
for (const { id } of threshold.CONFIG.snakeTypes) threshold.state.progress[id] = 2700;
assert.equal(threshold.updateStageLobby("milestone"), false, "level-eight snakes do not qualify for the separate milestone");
for (const { id } of threshold.CONFIG.snakeTypes) threshold.state.progress[id] = 10400;
assert.equal(threshold.updateStageLobby("milestone"), true);
assert.equal(threshold.state.players.p1.stageTwo.gold, 5);
assert.equal(threshold.state.players.p1.stageTwo.energyApples, 3);
assert.equal(threshold.updateStageLobby("milestone"), false);

const challenge = createGameHarness(JSON.parse(stageHarness.storage.get("snake-players"))).api;
assert.equal(challenge.selectStage(2), true);
assert.equal(challenge.newGame(), true, "an old pending chest does not block the second stage");
assert.equal(challenge.state.powerups.shieldCharges, 0);
assert.equal(challenge.state.powerups.magnetUntil, 0);
assert.equal(challenge.state.pendingShopItems.shield, 1);
assert.equal(challenge.state.players.p1.stageTwo.energy.sprout.value, 80);
assert.equal(challenge.state.players.p1.stageTwo.energy.fire.value, 100);
assert.equal(challenge.newGame(), false, "double start cannot spend energy twice");
assert.equal(challenge.state.players.p1.stageTwo.energy.sprout.value, 80);
assert.equal(challenge.state.apples.filter(apple => apple.stageTarget).length, 3);
function enterDepot(game) {
  const center = Math.floor(game.CONFIG.cells / 2);
  game.state.snake.body = game.state.snake.body.map((_, i) => ({ x: center - 1 - i, y: center }));
  game.state.snake.direction = { x: 1, y: 0 };
  game.state.snake.nextDirection = { x: 1, y: 0 };
  game.step(0);
}
function carryTarget(game) {
  const index = game.state.apples.findIndex(apple => apple.stageTarget);
  assert.ok(index >= 0);
  game.collectAppleAt(index, 0, { magnet: true });
}
enterDepot(challenge);
assert.equal(challenge.state.stageRound.count, 0, "empty deposits are a normal move");
const initialLength = challenge.state.snake.body.length;
carryTarget(challenge);
carryTarget(challenge);
assert.equal(challenge.state.stageRound.carried, 2);
assert.equal(challenge.state.stageRound.count, 0, "picking up a fruit does not deliver it");
assert.equal(challenge.state.snake.body.length, initialLength + 2);
enterDepot(challenge);
assert.equal(challenge.state.stageRound.count, 2);
assert.equal(challenge.state.stageRound.carried, 0);
assert.equal(challenge.state.snake.body.length, initialLength);
for (let i = 0; i < 4; i++) carryTarget(challenge);
assert.equal(challenge.state.stageRound.carried, 4);
assert.equal(challenge.state.phase, "playing", "the full goal only wins after delivery");
assert.equal(challenge.state.apples.some(apple => apple.stageTarget), false);
enterDepot(challenge);
assert.equal(challenge.state.phase, "gameover");
assert.equal(challenge.finishStageRound(true), false);
assert.equal(challenge.state.players.p1.stageTwo.gold, 3);
assert.equal(challenge.state.players.p1.stageTwo.energyApples, 2);
assert.equal(challenge.state.pendingChest.candy, 42, "stage two leaves the old chest intact");
assert.equal(challenge.selectStage(1), true);
assert.equal(challenge.newGame(), false, "the old chest still blocks the first stage");
challenge.claimRoundChest();
assert.equal(challenge.state.pendingChest, null);

assert.equal(challenge.selectStage(2), true);
assert.equal(challenge.selectStageMap("stone"), true);
assert.equal(challenge.newGame(), false, "unowned maps cannot start");
assert.equal(challenge.updateStageLobby("map", "stone"), true);
assert.equal(challenge.newGame(), true);
assert.ok(challenge.state.obstacles.some(cell => cell.x === 27 && cell.y === 15));
assert.equal(challenge.state.snake.body[0].x, 6);
assert.equal(challenge.state.apples.some(apple => apple.stageTarget), false);
assert.equal(challenge.state.stageRound.maze.openGate, 0);
assert.equal(challenge.activateStageSkill("magnet"), true);
assert.equal(challenge.activateStageSkill("shield"), true);
assert.equal(challenge.activateStageSkill("magnet"), false);
challenge.state.snake.body = [{ x: 26, y: 15 }, { x: 25, y: 15 }, { x: 24, y: 15 }];
challenge.state.snake.direction = { x: 1, y: 0 };
challenge.state.snake.nextDirection = { x: 1, y: 0 };
challenge.step(0);
assert.equal(challenge.state.snake.body[0].x, 26, "a shield does not move the snake through stone");
assert.equal(challenge.state.recovering, true);
assert.equal(challenge.state.stageRound.shieldUntil, 0);
challenge.setDirection("up");
assert.equal(challenge.state.recovering, false);
challenge.finishStageRound(true);
assert.equal(challenge.selectStageMap("moon"), true);
assert.equal(challenge.updateStageLobby("map", "moon"), true);
assert.equal(challenge.newGame(), true);
challenge.state.selectedSnakeType = challenge.CONFIG.snakeTypes.find(type => type.id === "sprout");
const target = () => challenge.state.apples.find(apple => apple.stageTarget);
assert.equal(target().x, challenge.moonTrackLayout.left, "the first target starts at the left");
challenge.state.snake.body = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
challenge.state.apples = [challenge.planMoonTarget({ x: 16, y: 7, previous: { x: 15, y: 7 }, type: "gold", stageTarget: true }, () => 0)];
challenge.state.boardPowerups = [];
const forecast = target().forecast;
assert.equal(challenge.moveStageTarget(), false);
challenge.advanceGameClock(2000);
assert.equal(challenge.moveStageTarget(), true);
assert.equal(target().x, 17);
assert.equal(target().forecast, forecast, "the forecast is still locked upon arrival at the junction");
challenge.state.snake.body = [{ x: 10, y: 10 }, target().next, { x: 8, y: 10 }];
challenge.advanceGameClock(2000);
assert.equal(challenge.moveStageTarget(), false);
assert.equal(target().forecast, forecast, "a body obstruction does not change a locked turn");
challenge.state.phase = "paused";
challenge.state.timing.lastFrameAt = 500;
challenge.advanceGameClock(10_000);
assert.equal(challenge.getGameNow(), 4000);
assert.equal(challenge.resumeRound(), true);
assert.equal(challenge.state.timing.lastFrameAt, 0);
challenge.state.snake.body = [target().next, { x: 10, y: 10 }, { x: 8, y: 10 }];
challenge.advanceGameClock(2000);
assert.equal(challenge.moveStageTarget(), true);
assert.equal(challenge.state.stageRound.count, 1, "the apple can move onto the head");
assert.equal(challenge.state.snake.body.length, 4);
assert.ok(challenge.state.score > 0);
assert.equal(target().x, challenge.moonTrackLayout.right, "the second target starts at the right");
assert.equal(challenge.state.stageRound.targetMoveAt, 8000, "rebirth gets a fresh two-second interval");
const movingTarget = target();
challenge.state.apples = [movingTarget];
challenge.state.snake.body = [{ x: movingTarget.x - 1, y: movingTarget.y },
  { x: movingTarget.x - 2, y: movingTarget.y }, { x: movingTarget.x - 3, y: movingTarget.y }];
assert.equal(challenge.activateStageSkill("magnet"), true);
challenge.applyMagnetPull();
assert.equal(challenge.state.stageRound.count, 1, "moving targets are caught by the head, not a magnet");
const priorScore = challenge.state.score;
challenge.step(0);
assert.equal(challenge.state.stageRound.count, 2);
assert.equal(challenge.state.snake.body.length, 4);
assert.ok(challenge.state.score > priorScore);

challenge.state.snake.body = [{ x: 1, y: 1 }, { x: 1, y: 2 }];
challenge.state.obstacles = [{ x: 2, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }];
challenge.state.apples = [];
challenge.replenishStageTargets();
assert.equal(challenge.state.apples.length, 0, "targets do not spawn beyond a sealed opening");
challenge.state.obstacles = [];
challenge.advanceGameClock(2000);
assert.equal(challenge.moveStageTarget(), true, "a pending spawn retries when the route is available");
assert.equal(target().x, challenge.moonTrackLayout.left, "failed spawns do not advance the side");
challenge.finishStageRound(false);
challenge.selectStageMap("orchard");
challenge.chooseSnake("ocean");
assert.equal(challenge.newGame(), true);
challenge.state.snake.body = [{ x: 35, y: 12 }, { x: 34, y: 12 }, { x: 33, y: 12 }];
challenge.state.apples = [{ x: 0, y: 12, type: "gold", stageTarget: true }];
challenge.state.boardPowerups = [];
challenge.step(0);
assert.equal(challenge.state.stageRound.carried, 1, "a wrapped landing collects the target");
assert.equal(challenge.state.stageRound.count, 0);
challenge.finishStageRound(false);
assert.equal(challenge.newGame(), true);
assert.equal(challenge.state.stageRound.carried, 0, "a new run does not retain the old load");

const orchardSave = JSON.parse(stageHarness.storage.get("snake-players"));
orchardSave.players.p1.stageTwo.maps.orchard.cleared = true;
const orchard = createGameHarness(orchardSave).api;
orchard.selectStage(2);
orchard.chooseSnake("fire");
assert.equal(orchard.newGame(), true);
const depot = orchard.state.stageRound.depot;
assert.ok([...orchard.state.apples, ...orchard.state.boardPowerups].every(item =>
  item.x !== depot.x || item.y !== depot.y));
assert.ok(orchard.state.apples.filter(item => item.stageTarget).every(item =>
  Math.abs(item.x - depot.x) + Math.abs(item.y - depot.y) >= 8));
for (let i = 0; i < 6; i++) carryTarget(orchard);
assert.equal(orchard.state.phase, "playing");
assert.equal(orchard.state.stageRound.count, 0);
assert.equal(orchard.state.snake.body.length, 9);
orchard.state.apples.push({ x: 0, y: 0, type: "normal" });
orchard.collectAppleAt(orchard.state.apples.length - 1, 0, { magnet: true });
assert.equal(orchard.state.snake.body.length, 10);
orchard.state.apples.push({ x: 0, y: 0, type: "shrink" });
orchard.collectAppleAt(orchard.state.apples.length - 1, 0, { magnet: true });
assert.equal(orchard.state.snake.body.length, 9, "shrinking preserves all cargo");
orchard.state.apples.push({ x: 0, y: 0, type: "gold" });
orchard.collectAppleAt(orchard.state.apples.length - 1, 0, { magnet: true });
assert.equal(orchard.state.stageRound.carried, 6, "ordinary gold does not count as cargo");
assert.equal(orchard.state.snake.body.length, 10);
orchard.state.snake.body = orchard.state.snake.body.map((_, i) => ({
  x: i === 2 ? depot.x : depot.x - 1 - i, y: depot.y
}));
assert.equal(orchard.state.talent.firePassCharges, 1);
orchard.state.apples = [];
orchard.state.boardPowerups = [];
orchard.step(0);
assert.equal(orchard.state.phase, "gameover", "a legal fire pass can reach the depot");
assert.equal(orchard.state.snake.body.length, 4, "delivery removes cargo but leaves ordinary growth");
assert.equal(orchard.state.coins, 20);
assert.equal(orchard.state.players.p1.stageTwo.gold, 0);

for (const movingCatch of [false, true]) {
  const saved = JSON.parse(stageHarness.storage.get("snake-players"));
  saved.players.p1.stageTwo.maps.moon = { owned: true, cleared: movingCatch };
  const moonGame = createGameHarness(saved).api;
  moonGame.selectStage(2);
  moonGame.selectStageMap("moon");
  assert.equal(moonGame.newGame(), true);
  moonGame.state.stageRound.count = 3;
  const apple = moonGame.state.apples.find(item => item.stageTarget);
  const catchCell = movingCatch ? apple.next : apple;
  const x = catchCell.x - Number(!movingCatch);
  moonGame.state.snake.body = [{ x, y: catchCell.y }, { x: x - 1, y: catchCell.y }, { x: x - 2, y: catchCell.y }];
  moonGame.state.apples = [apple];
  moonGame.state.boardPowerups = [];
  if (movingCatch) {
    moonGame.advanceGameClock(2000);
    moonGame.moveStageTarget();
  } else moonGame.step(0);
  assert.equal(moonGame.state.phase, "gameover");
  assert.equal(moonGame.state.stageRound.count, 4);
  assert.equal(moonGame.state.snake.body.length, 4);
  assert.ok(moonGame.state.score > 0);
  assert.equal(moonGame.state.players.p1.stageTwo.gold, movingCatch ? 0 : 5);
  assert.equal(moonGame.state.coins, movingCatch ? 40 : 60);
  assert.equal(moonGame.finishStageRound(true), false);
  assert.equal(moonGame.state.roundHistory.length, 1);
}

const skins = createGameHarness(JSON.parse(stageHarness.storage.get("snake-players"))).api;
skins.state.players.p1.stageTwo.gold = 10;
assert.equal(skins.selectStage(2), true);
assert.equal(skins.chooseSnake("fire"), true);
assert.equal(skins.updateStageSkin("equip", "fire:score"), false);
assert.equal(skins.updateStageSkin("buy", "fire:score"), true);
assert.equal(skins.updateStageSkin("buy", "fire:score"), false);
assert.equal(skins.updateStageSkin("equip", "fire:score"), true);
assert.equal(skins.state.players.p1.stageTwo.gold, 6);
assert.equal(skins.getEffectiveAppleMultiplier(), 1.1);
assert.equal(skins.newGame(), true);
assert.equal(skins.updateStageSkin("equip", ""), false);
skins.finishStageRound(false);
assert.equal(skins.selectStage(1), true);
assert.equal(skins.getEffectiveAppleMultiplier(), 1.1);
skins.state.goldenRunner = { x: 3, y: 3 };
skins.collectGoldenRunner(0);
assert.equal(skins.state.score, 366, "the score skin also applies to the first-stage moving golden apple");
assert.equal(skins.state.best, 366);
skins.switchPlayer("p2");
assert.equal(skins.getEffectiveAppleMultiplier(), 1);

const unlockedSave = JSON.parse(stageHarness.storage.get("snake-players"));
const equipTalent = (id, random = Math.random) => {
  const harness = createGameHarness(unlockedSave, random).api;
  harness.state.players.p1.stageTwo.gold = 6;
  assert.equal(harness.selectStage(2), true);
  assert.equal(harness.chooseSnake(id), true);
  assert.equal(harness.updateStageSkin("buy", `${id}:talent`), true);
  assert.equal(harness.updateStageSkin("equip", `${id}:talent`), true);
  assert.equal(harness.newGame(), true);
  return harness;
};
const eat = (game, type) => {
  game.state.apples = [{ x: 1, y: 1, type }];
  game.collectAppleAt(0, 0);
};
const steady = equipTalent("sprout");
assert.equal(steady.state.talent.safeTurnCharges, 2);
steady.state.snake.body = [{ x: 35, y: 10 }, { x: 34, y: 10 }, { x: 33, y: 10 }];
steady.step(0);
assert.equal(steady.state.talent.safeTurnCharges, 1);
assert.equal(steady.state.snake.body[0].x, 35);
assert.equal(steady.state.recovering, true);
const fiery = equipTalent("fire");
eat(fiery, "gold");
eat(fiery, "gold");
eat(fiery, "gold");
assert.equal(fiery.state.talent.firePassCharges, 2);
const waves = equipTalent("ocean");
assert.equal(waves.state.talent.oceanWrapCharges, 2);
const berry = equipTalent("berry");
eat(berry, "slow");
assert.equal(berry.state.timing.speedEffectUntil, 9000);
const cloud = equipTalent("cloud");
eat(cloud, "slow");
assert.equal(cloud.state.timing.speedEffectUntil, 9000);
cloud.applyShopItem("slowTime");
assert.equal(cloud.state.timing.speedEffectUntil, 14880);
const rainbow = equipTalent("rainbow");
eat(rainbow, "shrink");
assert.equal(rainbow.state.score, 28);
const stars = equipTalent("coin");
eat(stars, "gold");
assert.equal(stars.state.coins, 20);
const candy = equipTalent("candy");
assert.equal(candy.addCandyPoints(20), 25);
const flower = equipTalent("flower");
flower.applyBoardPowerup({ x: 0, y: 0, type: "candy" });
assert.equal(flower.state.coins, 35);
const gemstone = equipTalent("gem");
gemstone.state.phase = "paused";
gemstone.state.chestChoices = [{ id: "candy", amount: 50 }];
gemstone.chooseMysteryChestReward("candy");
assert.equal(gemstone.state.coins, 70);
const spark = equipTalent("spark");
spark.state.combo = { count: 2, expireAt: 1 };
spark.state.best = 20;
eat(spark, "normal");
assert.equal(spark.state.score, 24);
assert.equal(spark.state.best, 24);
let firstRoll = null;
let seed = 20261129;
const harvest = equipTalent("apple", () => {
  if (firstRoll !== null) {
    const value = firstRoll;
    firstRoll = null;
    return value;
  }
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
});
firstRoll = 0.33;
eat(harvest, "gold");
assert.ok(harvest.state.apples.some(apple => !apple.stageTarget && apple.type === "gold"));

const permutations = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const directions = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const matches = (a, b) => a.x === b.x && a.y === b.y;
function routeTo(game, target, blocked, allowShortcut) {
  const initial = game.state.snake.body;
  const first = { body: initial, moves: [] };
  const frontier = [first];
  const visited = new Set([JSON.stringify(initial)]);
  for (let i = 0; i < frontier.length; i++) {
    const { body, moves } = frontier[i];
    if (matches(body[0], target)) return moves;
    for (const [direction, [x, y]] of Object.entries(directions)) {
      const head = { x: body[0].x + x, y: body[0].y + y };
      if (head.x < 0 || head.y < 0 || head.x >= game.CONFIG.cells || head.y >= game.CONFIG.cells || game.isStoneCell(head) ||
          blocked.some(cell => matches(cell, head)) || body.some(cell => matches(cell, head)) ||
          (!allowShortcut && game.stoneMazeLayout.gates.some(cell => matches(cell, head)))) continue;
      const next = [head, ...body.slice(0, -1)];
      const key = JSON.stringify(next);
      if (visited.has(key)) continue;
      visited.add(key);
      frontier.push({ body: next, moves: [...moves, direction] });
    }
  }
  assert.fail("a route to the next objective must exist");
}

function runMaze(order, allowShortcut, alreadyCleared = false) {
  const saved = JSON.parse(stageHarness.storage.get("snake-players"));
  saved.players.p1.stageTwo.maps.stone = { owned: true, cleared: alreadyCleared };
  const game = createGameHarness(saved).api;
  game.selectStage(2);
  game.selectStageMap("stone");
  assert.equal(game.newGame(), true);
  const { keys, exit, gates } = game.stoneMazeLayout;
  for (const object of [...game.state.apples, ...game.state.boardPowerups]) {
    assert.ok(![...keys, ...gates, exit].some(cell => matches(cell, object)));
  }
  let steps = 0;
  for (let index = 0; index <= order.length; index++) {
    const key = order[index];
    const blocked = order.slice(index + 1).map(id => keys[id]);
    for (const direction of routeTo(game, keys[key] || exit, blocked, allowShortcut)) {
      // Isolate the actual movement and gate logic from ordinary food growth in this fixture.
      game.state.apples = [];
      game.state.boardPowerups = [];
      game.setDirection(direction);
      game.advanceGameClock(game.state.timing.tickMs);
      game.step(steps++);
    }
    assert.equal(game.state.stageRound.maze.collected.size, Math.min(3, index + 1));
    if (index < 3) assert.equal(game.state.phase, "playing", "collecting keys alone is insufficient");
  }
  assert.equal(game.state.phase, "gameover");
  assert.equal(game.state.players.p1.stageTwo.maps.stone.cleared, true);
  assert.equal(game.state.players.p1.stageTwo.gold, alreadyCleared ? 0 : 4);
  assert.equal(game.state.coins, alreadyCleared ? 30 : 45);
  assert.equal(game.finishStageRound(true), false);
  assert.ok(game.getGameNow() < 120000);
  return steps;
}
let helpfulShortcuts = 0;
for (const order of permutations) {
  const outside = runMaze(order, false);
  const withShortcuts = runMaze(order, true);
  if (withShortcuts < outside) helpfulShortcuts++;
}
assert.ok(helpfulShortcuts >= 4, "at least four routes can benefit from the shortcut");
runMaze(permutations[0], true, true);

const edgeSave = JSON.parse(stageHarness.storage.get("snake-players"));
edgeSave.players.p1.stageTwo.maps.stone = { owned: true, cleared: false };
const mazeEdge = createGameHarness(edgeSave).api;
mazeEdge.selectStage(2);
mazeEdge.chooseSnake("fire");
mazeEdge.selectStageMap("stone");
mazeEdge.newGame();
const switchedMaze = mazeEdge.state.stageRound.maze;
const exits = mazeEdge.stoneMazeLayout.exit;
mazeEdge.state.apples = [];
mazeEdge.state.boardPowerups = [];
mazeEdge.state.snake.body = [{ x: exits.x - 1, y: exits.y }, { x: exits.x - 1, y: exits.y + 1 }, { x: exits.x - 2, y: exits.y + 1 }];
mazeEdge.step(0);
assert.equal(mazeEdge.state.phase, "playing", "a locked exit is a normal passable tile");
for (const id of [0, 1, 2]) switchedMaze.collected.add(id);
mazeEdge.state.snake.body = [{ x: exits.x - 1, y: exits.y }, { x: exits.x - 1, y: exits.y + 1 }, exits, mazeEdge.stoneMazeLayout.gates[0]];
switchedMaze.openGate = 3;
switchedMaze.pending.add(0);
mazeEdge.state.talent.firePassCharges = 1;
mazeEdge.step(1);
assert.equal(mazeEdge.isStoneCell(mazeEdge.stoneMazeLayout.gates[0]), true, "the door closes when the fire pass moves its tail away");
assert.equal(mazeEdge.state.phase, "gameover", "a legal fire pass can land on an unlocked exit");
assert.equal(mazeEdge.newGame(), true, "the maze can be restarted");
assert.equal(mazeEdge.state.stageRound.maze.collected.size, 0);
assert.equal(mazeEdge.state.stageRound.maze.openGate, 0);
const magnetMaze = mazeEdge.state.stageRound.maze;
magnetMaze.openGate = 1;
magnetMaze.pending.add(0);
mazeEdge.state.snake.body = [{ x: 9, y: 9 }, { x: 9, y: 10 }, { x: 9, y: 11 }, mazeEdge.stoneMazeLayout.gates[0]];
mazeEdge.state.apples = [{ x: 8, y: 9, type: "shrink" }];
mazeEdge.state.boardPowerups = [];
mazeEdge.activateStageSkill("magnet");
mazeEdge.activateStageSkill("shield");
mazeEdge.step(2);
assert.equal(mazeEdge.state.recovering, true, "magnet pickup can be followed by a shield recovery");
assert.equal(mazeEdge.isStoneCell(mazeEdge.stoneMazeLayout.gates[0]), true, "shrinking also closes an empty pending gate");

console.log("game rule runtime checks passed");
