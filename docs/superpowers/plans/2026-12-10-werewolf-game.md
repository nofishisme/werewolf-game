# 月蚀狼人杀 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付一个纯静态前端、单人对战 8 个 AI 的 9 人局狼人杀网页游戏（暗黑月光奇幻视觉），双击 `index.html` 即玩。

**Architecture:** 原生 HTML/CSS/JS，零依赖、零构建，经典 `<script>` 按序加载并共享 `window.WW` 命名空间。`engine.js` 是纯同步状态机（发牌、夜晚、白天、投票、胜负），`ai.js` 是只读「玩家视图」的纯决策函数（怀疑度、夜晚行动、发言意图、投票），`ui.js` 负责渲染与动效（Promise 形式的操作面板），`main.js` 以 `await` 编排引擎 ↔ AI ↔ UI 的循环。

**Tech Stack:** HTML5 + CSS3 + ES2020 原生 JS；WebAudio 合成音效；Node.js v24 内置 `node:test` 做纯逻辑单测（仅测试用，运行时无 Node 依赖）。

**Spec:** `docs/superpowers/specs/2026-12-10-werewolf-game-design.md`（执行前先读，规则与裁定的唯一权威）

## Global Constraints

- 纯静态：无构建、无 npm 运行时依赖、无外部图片/字体/音频文件；双击 `index.html`（file://）可玩。
- 脚本以经典 `<script>` 顺序加载：`data.js → engine.js → ai.js → ui.js → main.js`；通过 `window.WW` 命名空间协作；`engine.js`/`ai.js` 不得触碰 DOM。
- 屏幕目标：Chrome/Edge 桌面，1280×720 最佳；≥1024px 宽度使用环形座位布局。
- 色板：午夜蓝 `#0b1220 → #111b30`、月光银 `#cfd8e8`、血月红 `#b33a4a`、金 `#c9a34a`、羊皮纸 `#e8dcc0`；标题字体栈 `KaiTi, STKaiti, "Songti SC", serif`，正文 `"Microsoft YaHei", "PingFang SC", sans-serif`。
- 全部界面文案为中文；代码标识符用英文。
- 规则常量（来自 spec §4）：9 人 = 3 狼 + 预言家/女巫/猎人 + 3 村民；屠边胜负；平票无人出局；出局亮身份；遗言仅限第一夜死者与被放逐者；女巫同夜只能用一瓶药；猎人被毒禁枪、被刀/被投可开枪；狼全灭判好人胜优先于屠边。
- 音效：WebAudio 合成、首次用户点击后初始化 `AudioContext`、可全局静音。
- 尊重 `prefers-reduced-motion`；本机测试命令为 `npm test`（= `node --test tests/`）。
- 每个逻辑文件用 IIFE 包裹：`(function (root) { const WW = root.WW = root.WW || {}; ... })(typeof window !== 'undefined' ? window : globalThis);`，保证浏览器与 Node 测试双端可用。
- Node 测试不引入任何第三方包。

## Review Focus

（spec 隐含、最可能让玩家踩坑的 5 类问题；每条都已在归属任务里安排了测试或验收步骤）

1. **人类玩家死亡后流程卡死**：死者不再被询问操作，夜晚/白天自动走完并进入观战——归属 Task 15（编排层门控）与 Task 17（E2E 实测）。
2. **同批死亡中的胜负优先级**：狼人全灭必须判好人胜，即使屠边条件同时达成——归属 Task 5（白盒优先级测试 + 猎人枪杀最后一狼的流程测试）。
3. **猎人权能边界**：被毒禁枪（含同夜先被刀再被毒的双死因）、被刀/被投可枪、被带走的玩家无遗言——归属 Task 4、Task 5 测试。
4. **平票与全员弃票**：无人出局、对局继续、不死循环——归属 Task 5 测试与 Task 9 的 100 局 fuzz。
5. **AI 信息隔离**：AI 视图不含未公开身份与他人私密信息，AI 实现只接收 view 参数——归属 Task 3 的视图测试与 Task 6–8 全部基于视图构造的测试。

---

## 文件结构

```
first_demo/
├── index.html                 # 单页骨架：天空、菜单、对局、覆盖层、结算
├── css/style.css              # 全部视觉：色板、天空、座位、面板、动效、媒体查询
├── js/data.js                 # WW.DATA：角色、AI 人设、性格参数、发言模板库、UI 文案
├── js/engine.js               # WW.GameEngine：纯同步游戏状态机（无 DOM）
├── js/ai.js                   # WW.AI：视图驱动的纯决策函数（无 DOM）
├── js/ui.js                   # WW.UI：渲染、动画、sound、Promise 交互面板
├── js/main.js                 # 启动与编排：human 操作 await、观战、加速、跳过
├── tests/helpers/load.js      # Node 里按序 require 三个逻辑文件，返回 globalThis.WW
├── tests/helpers/rng.js       # mulberry32 种子随机
├── tests/helpers/factory.js   # 构造 AI 测试用的 view 对象
├── tests/helpers/autoplay.js  # 全 AI 自动对局 harness（测试专用）
├── tests/smoke.test.js
├── tests/data.test.js
├── tests/engine.setup.test.js
├── tests/engine.night.test.js
├── tests/engine.day.test.js
├── tests/ai.night.test.js
├── tests/ai.speech.test.js
├── tests/ai.vote.test.js
├── tests/gameflow.test.js
├── package.json               # 仅 scripts.test，无依赖
├── README.md
└── docs/…（已有设计文档与本计划）
```

load.js 随任务逐步扩展 require 列表（Task 2 只 require data.js，Task 3 加 engine.js，Task 6 加 ai.js）。

---

### Task 1: 脚手架与测试基座

**Files:**
- Create: `package.json`, `.gitignore`, `README.md`, `tests/helpers/rng.js`, `tests/smoke.test.js`

**Interfaces:**
- Produces: `mulberry32(seed: number) -> () => number`（种子 RNG，`[0,1)`）；`npm test` 运行全部测试。

- [ ] **Step 1: 初始化仓库与分支**

```bash
cd g:/project/claude_code/first_demo
git init
git checkout -b feat/werewolf-game
```

- [ ] **Step 2: 写 .gitignore 与 package.json**

```gitignore
node_modules/
.vscode/
*.log
docs/screenshots/
```

```json
{
  "name": "moon-eclipse-werewolf",
  "private": true,
  "version": "1.0.0",
  "scripts": { "test": "node --test tests/" }
}
```

`README.md` 先写一行项目名 + 「双击 index.html 游玩；`npm test` 运行测试」，Task 17 再完善。

- [ ] **Step 3: 写种子 RNG 及失败测试**

```js
// tests/helpers/rng.js
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
module.exports = { mulberry32 };
```

```js
// tests/smoke.test.js
const test = require('node:test');
const assert = require('node:assert');
const { mulberry32 } = require('./helpers/rng.js');

test('mulberry32 同种子同序列，值域 [0,1)', () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.strictEqual(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test`（先运行一次确认 `smoke.test.js` PASS，RNG 无依赖可直接通过）

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "chore: scaffold project with seeded rng and test runner

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 基础数据 data.js

**Files:**
- Create: `js/data.js`, `tests/helpers/load.js`, `tests/data.test.js`

**Interfaces:**
- Produces: `WW.DATA = { ROLES, ROLE_SETUP, AI_PROFILES, PERSONALITIES, HUMAN_NAME }`
  - `ROLES: { wolf|seer|witch|hunter|villager: { name: string, camp: 'wolf'|'good', desc: string } }`
  - `ROLE_SETUP: string[]`（长度 9：3 wolf、seer、witch、hunter、3 villager）
  - `AI_PROFILES: Array<{ name: string, personality: 'aggressive'|'steady'|'suspicious'|'silent' }>`（恰 8 条，名字不重复）
  - `PERSONALITIES: { [k]: { accuseChance, strongBias, noise, abstainChance, flavors: string[] } }`
  - `HUMAN_NAME: '旅人'`
- `tests/helpers/load.js` 本任务只 require `../../js/data.js`，返回 `globalThis.WW`。

- [ ] **Step 1: 写失败测试**

```js
// tests/data.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');

test('角色配置为 9 人标准局', () => {
  const { ROLE_SETUP, ROLES } = WW.DATA;
  assert.strictEqual(ROLE_SETUP.length, 9);
  assert.strictEqual(ROLE_SETUP.filter(r => r === 'wolf').length, 3);
  assert.strictEqual(ROLE_SETUP.filter(r => r === 'villager').length, 3);
  ['seer', 'witch', 'hunter'].forEach(r => assert.ok(ROLE_SETUP.includes(r)));
  Object.values(ROLES).forEach(r => assert.ok(r.name && r.desc && ['wolf', 'good'].includes(r.camp)));
});

test('8 个 AI 人设与性格参数完整', () => {
  const { AI_PROFILES, PERSONALITIES } = WW.DATA;
  assert.strictEqual(AI_PROFILES.length, 8);
  assert.strictEqual(new Set(AI_PROFILES.map(p => p.name)).size, 8);
  AI_PROFILES.forEach(p => assert.ok(PERSONALITIES[p.personality], p.personality));
  Object.values(PERSONALITIES).forEach(p => {
    assert.ok(p.accuseChance >= 0 && p.accuseChance <= 1);
    assert.ok(p.strongBias >= 0 && p.strongBias <= 1);
    assert.ok(p.noise >= 0 && p.abstainChance >= 0 && p.abstainChance <= 0.2);
    assert.ok(Array.isArray(p.flavors) && p.flavors.length >= 3);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/data.test.js` — Expected: FAIL（`WW.DATA` undefined）

- [ ] **Step 3: 实现 js/data.js**

IIFE 挂载 `WW.DATA`。内容：5 个角色（中文名、阵营、技能描述）；9 阵容数组；8 个 AI 人设 —— 墨鸦/aggressive、青灯/steady、霜降/suspicious、白鸢/silent、知秋/steady、夜航/aggressive、铁牛/silent、阿岚/suspicious；四种性格参数采用下面数值，`flavors` 各 ≥3 条中文口头禅（如 aggressive：「别磨叽，直接投。」）：

```js
aggressive: { accuseChance: 0.85, strongBias: 0.75, noise: 18, abstainChance: 0, flavors: [...] },
steady:     { accuseChance: 0.50, strongBias: 0.40, noise: 10, abstainChance: 0.05, flavors: [...] },
suspicious: { accuseChance: 0.65, strongBias: 0.55, noise: 22, abstainChance: 0.02, flavors: [...] },
silent:     { accuseChance: 0.30, strongBias: 0.30, noise: 8,  abstainChance: 0.10, flavors: [...] },
```

- [ ] **Step 4: 运行测试确认通过 + 提交**

Run: `node --test tests/data.test.js` — Expected: PASS

```bash
git add -A
git commit -m "feat: static game data — roles, ai personas, personalities

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: 引擎 · 初始化与隐私视图

**Files:**
- Create: `js/engine.js`, `tests/engine.setup.test.js`
- Modify: `tests/helpers/load.js`（追加 `require('../../js/engine.js')`）

**Interfaces:**
- Produces: `new WW.GameEngine({ rng })`；`engine.setup({ humanSeat, humanRole, roles, names })`；`engine.players[seat] = { seat, name, personality, isHuman, role, alive, deathDay, deathCauses, revealedRole, seerChecks, antidoteLeft, poisonLeft }`；`engine.day`（从 0 开始）、`engine.phase`、`engine.memory = { speeches: [], votes: [], deaths: [] }`、`engine.pendingHunterShot`、`engine.pendingLastWords`。
- Produces: `engine.getAliveSeats() -> number[]`；`engine.getViewFor(seat) -> View`；`engine.getSpectatorView() -> { day, phase, players: [{seat,name,alive,role}], memory }`。
- View 形状（后续 AI 与 UI 都依赖，必须逐字实现）：

```js
{
  day: number, phase: string,
  players: [{ seat, name, alive, revealedRole }],   // 9 项；绝不包含 role / personality
  aliveSeats: number[],
  memory: { speeches: [], votes: [], deaths: [] },   // structuredClone 深拷贝
  speakingOrder: number[],
  self: {
    seat, role, alive, personality,
    teammates: number[],          // 狼：全部狼队友 seat（含已死者）；非狼 []
    seerChecks: [{ target, isWolf, day }],   // 预言家本人；非预言家 []
    witch: null            // 非女巫
         | { antidoteLeft: boolean, poisonLeft: boolean, seenVictim: number|null }
  }
}
```

- 发牌规则：`roles` 缺省用 `WW.DATA.ROLE_SETUP`，用注入 `rng` 做 Fisher–Yates 洗牌；`humanRole` 指定时，在 roles 数组中找第一个该角色并与 `humanSeat` 位置交换（保证人类拿到该角色，其余牌型不变）。`humanSeat` 缺省用 rng 随机 0–8，也接受 `null`（纯 AI 对局，测试用）。AI 座位按顺序取 `AI_PROFILES` 的姓名与性格；人类座位名 `HUMAN_NAME`、性格 `null`。启动时 `phase='setup'`、`day=0`。

- [ ] **Step 1: 写失败测试**

```js
// tests/engine.setup.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { mulberry32 } = require('./helpers/rng.js');

test('setup 随机发牌，角色数量正确', () => {
  const e = new WW.GameEngine({ rng: mulberry32(1) });
  e.setup({});
  assert.deepStrictEqual(
    e.players.map(p => p.role).sort(),
    ['wolf','wolf','wolf','seer','witch','hunter','villager','villager','villager'].sort()
  );
  assert.strictEqual(e.players.filter(p => p.isHuman).length, 1);
  assert.strictEqual(e.day, 0);
  assert.strictEqual(e.phase, 'setup');
});

test('指定 roles/humanSeat/humanRole 时精确生效', () => {
  const e = new WW.GameEngine({ rng: mulberry32(2) });
  e.setup({ humanSeat: 0, humanRole: 'seer', roles: ['villager','wolf','wolf','wolf','seer','witch','hunter','villager','villager'] });
  assert.strictEqual(e.players[0].role, 'seer');
  assert.ok(e.players[0].isHuman);
  assert.strictEqual(e.players.filter(p => p.isHuman).length, 1);
});

test('getViewFor 不泄露未公开身份与私密信息', () => {
  const e = new WW.GameEngine({ rng: mulberry32(3) });
  e.setup({ humanSeat: 0, roles: ['villager','wolf','wolf','wolf','seer','witch','hunter','villager','villager'] });
  const v = e.getViewFor(0);
  assert.strictEqual(v.players.length, 9);
  v.players.forEach(p => {
    assert.ok(!('role' in p));
    assert.strictEqual(p.revealedRole, null);
  });
  assert.strictEqual(v.self.role, 'villager');
  assert.deepStrictEqual(v.self.teammates, []);
  assert.deepStrictEqual(v.self.seerChecks, []);
  assert.strictEqual(v.self.witch, null);
  // 狼队友只对狼可见：
  const wolfView = e.getViewFor(1);
  assert.deepStrictEqual(wolfView.self.teammates.sort(), [2, 3]);
  // 预言家的私密验人记录只在本人视图，且视图与引擎状态不共享引用：
  const seerView = e.getViewFor(4);
  assert.ok(Array.isArray(seerView.self.seerChecks));
  seerView.self.seerChecks.push({ target: 0, isWolf: false, day: 1 });
  assert.strictEqual(e.getViewFor(4).self.seerChecks.length, 0);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/engine.setup.test.js` — Expected: FAIL（`WW.GameEngine` undefined）

- [ ] **Step 3: 实现 js/engine.js（构造器 / setup / 查询 / 视图）**

要点：IIFE + `class GameEngine` 挂到 `WW.GameEngine`；视图返回全新对象（`structuredClone(this.memory)`，self 字段逐项拷贝）；发牌用注入 rng；非法 `humanRole`（不在 roles 中）抛 `Error('humanRole 无效')`。本任务先实现上述与 `memory`/`pending*` 的初始化，夜晚/白天方法在后续任务补充。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test tests/engine.setup.test.js` — Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: engine setup, dealing, privacy-safe player views

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 引擎 · 夜晚（狼/女巫/预言家/黎明）

**Files:**
- Modify: `js/engine.js`
- Create: `tests/engine.night.test.js`

**Interfaces:**
- Consumes: Task 3 的引擎状态与 View。
- Produces（错误一律 `throw new Error(中文消息)`，关键消息含 `阶段` / `目标无效` / `解药已用完` / `毒药已用完` / `同一晚只能使用一瓶药` / `该目标已查验过` / `角色不允许此操作`）：
  - `beginNight()`：`day++`，重置 `night = { wolfVotes:{}, wolfTarget:null, savedSeat:null, poisonTarget:null, seerCheck:null }`，`phase='night_wolves'`；若 `getWinner()` 非空则抛错。
  - `recordWolfVote(seat, target|null)`：仅存活狼可投；target 为 null 或存活的非狼。
  - `resolveWolfKill() -> { target: number|null }`：要求每个存活狼都已 `recordWolfVote`（否则抛「阶段」类错误）；**若人类狼存活，则人类狼的选择为最终刀口；否则多数决（平票按 rng 在并列中随机）**；写入 `night.wolfTarget`，`phase='night_witch'`。
  - `recordWitchAction({ action: 'save'|'poison'|'none', poisonTarget?: number|null })`：阶段 `night_witch`；女巫存活；`save` 需解药未用且有被刀者；`poison` 需毒药未用且目标存活；每瓶药全局一次；同夜已用任一药则抛「同一晚只能使用一瓶药」；`phase='night_seer'`。未调用时默认为 `none`。
  - `recordSeerCheck(target)`：阶段 `night_seer`；预言家存活；目标存活、非自己、未查验过；记录到该玩家 `seerChecks`。
  - `resolveNight() -> { deaths: [{ seat, causes: ['wolf'|'poison'] }], wolfTarget, savedSeat, poisonTarget }`：从 `night_witch` 或 `night_seer` 阶段调用；把死亡写入 `players`（alive=false、deathDay、deathCauses、revealedRole）与 `memory.deaths`（`{seat, day, causes, role}`）；若第一夜有死者则 `pendingLastWords = [所有第一夜死者 seat]`；若死者含猎人且 **causes 不含 'poison'** 则 `pendingHunterShot = { seat, kind: 'night' }`；`phase = pendingHunterShot ? 'hunter_shot' : 'dawn'`。**同一目标同时被刀被毒时 causes 合并为 `['wolf','poison']`（毒杀禁枪）**。
  - 女巫视图的 `seenVictim` = 本夜 `night.wolfTarget`（resolveWolfKill 之后可见）。

- [ ] **Step 1: 写失败测试**

```js
// tests/engine.night.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { mulberry32 } = require('./helpers/rng.js');

const ROLES = ['wolf','wolf','wolf','seer','witch','hunter','villager','villager','villager'];
function makeEngine(opts = {}) {
  const e = new WW.GameEngine({ rng: mulberry32(opts.seed || 9) });
  e.setup({ humanSeat: opts.humanSeat === undefined ? null : opts.humanSeat, roles: ROLES });
  return e;
}

test('狼人多数决出刀；人类狼存活时其选择为刀口', () => {
  const e = makeEngine();
  e.beginNight();
  e.recordWolfVote(0, 4); e.recordWolfVote(1, 5); e.recordWolfVote(2, 5);
  assert.deepStrictEqual(e.resolveWolfKill(), { target: 5 });

  const e2 = makeEngine({ humanSeat: 0 });
  e2.beginNight();
  e2.recordWolfVote(1, 5); e2.recordWolfVote(2, 5); e2.recordWolfVote(0, 4);
  assert.deepStrictEqual(e2.resolveWolfKill(), { target: 4 });
});

test('女巫解药救人不产生死亡；同夜只能用一瓶药', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 4));
  e.resolveWolfKill();
  const wv = e.getViewFor(4); // 女巫在 seat 4
  assert.strictEqual(wv.self.witch.seenVictim, 4);
  e.recordWitchAction({ action: 'save' });
  assert.throws(() => e.recordWitchAction({ action: 'poison', poisonTarget: 7 }), /同一晚只能使用一瓶药/);
  const r = e.resolveNight();
  assert.deepStrictEqual(r.deaths, []);
  assert.strictEqual(e.players[4].alive, true);
  // 解药全局已用完
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 6));
  e.resolveWolfKill();
  assert.throws(() => e.recordWitchAction({ action: 'save' }), /解药已用完/);
});

test('毒药毒死目标；毒猎人不设开枪', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 7));
  e.resolveWolfKill();
  e.recordWitchAction({ action: 'poison', poisonTarget: 5 });
  const r = e.resolveNight();
  assert.deepStrictEqual(r.deaths.map(d => d.seat).sort(), [5, 7]);
  assert.strictEqual(e.pendingHunterShot, null);
  assert.strictEqual(e.players[5].alive, false);
  assert.strictEqual(e.players[5].revealedRole, 'hunter');
});

test('猎人被狼刀可开枪（pending 存在）', () => {
  const e = makeEngine();
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 5));
  e.resolveWolfKill();
  e.recordWitchAction({ action: 'none' });
  e.resolveNight();
  assert.deepStrictEqual(e.pendingHunterShot, { seat: 5, kind: 'night' });
  assert.strictEqual(e.phase, 'hunter_shot');
  assert.strictEqual(e.getWinner(), null); // 待开枪期间禁止判胜
});

test('预言家查验私密且不可重复验/验自己', () => {
  const e = makeEngine();
  e.beginNight(); [0,1,2].forEach(s => e.recordWolfVote(s, 7));
  e.resolveWolfKill(); e.recordWitchAction({ action: 'none' });
  e.recordSeerCheck(0);
  assert.deepStrictEqual(e.getViewFor(3).self.seerChecks, [{ target: 0, isWolf: true, day: 1 }]);
  assert.throws(() => e.recordSeerCheck(0), /该目标已查验过/);
  assert.throws(() => e.recordSeerCheck(3), /目标无效/);
  const r = e.resolveNight();
  assert.strictEqual(e.getViewFor(3).self.seerChecks.length, 1);
  assert.strictEqual(r.deaths[0].seat, 7);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/engine.night.test.js` — Expected: FAIL（方法不存在）

- [ ] **Step 3: 实现夜晚方法**

顺序与状态字段严格按 Interfaces；平票随机用注入 rng；所有写入先验证阶段与角色。

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test tests/engine.night.test.js` — Expected: PASS（连同 setup 测试一起跑：`npm test`）

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: engine night phase — wolf kill, witch potions, seer checks, dawn resolution

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 5: 引擎 · 白天、投票、猎人开枪、遗言与胜负

**Files:**
- Modify: `js/engine.js`
- Create: `tests/engine.day.test.js`

**Interfaces:**
- Consumes: Task 3/4 引擎。
- Produces：
  - `beginDiscussion() -> number[]`：需 `pendingHunterShot === null` 且阶段为 `dawn`/`exile`；发言顺序 = 从「本轮第一个死者」的下一位存活者开始顺时针（无死者则 rng 随机起点），返回存活者顺时针数组；`phase='discussion'`，`speechIndex` 归零。
  - `recordSpeech(seat, intent)`：阶段 `discussion`；必须按 `speakingOrder` 顺序、且是存活者。intent 校验：`claim` 为 null 或 `{role, checkTarget, checkResult}`，`role==='seer'` 时 checkTarget(0-8) 与 checkResult('wolf'|'good') 必填，其他角色两者为 null；`accusation` 为 null 或 `{target, strength:'strong'|'weak'}`（target 存活且非自己）；`stance` 为 null 或 `{target, kind:'support'|'oppose'}`（同上）；`note` 为 string（≤50 字符）；`text` 为 string。违规抛「发言不合法」。
  - `beginVote()`：阶段 `discussion` 且所有存活者都已发言；`phase='voting'`。
  - `recordVote(seat, target|null)`：阶段 `voting`；投票者存活；target 为 null 或存活且非自己。
  - `resolveVote() -> { tally: [{seat, count, voters}], exiledSeat }`：要求全部存活者已投；**tally 仅含得票 ≥1 的座位，按 count 降序、同票按 seat 升序，voters 为按 seat 升序的投票者数组**；票数最高者出局，**平票或全弃票 → exiledSeat=null**；出局者死亡（causes:['vote']、亮身份、写 memory.deaths）、`pendingLastWords=[exiledSeat]`；若出局者是猎人则 `pendingHunterShot={seat, kind:'vote'}`；阶段变为 `hunter_shot` 或 `exile`；把本轮投票写入 `memory.votes`（`{day, votes:[{from,to}], tally, exiledSeat}`）。
  - `recordHunterShot(target|null) -> { deaths: [{seat, causes}] }`：仅当 `pendingHunterShot` 存在；target 为 null 或存活者；记录死亡（causes:['hunter_shot']、亮身份），清空 pending，阶段回到 `dawn`/`exile`（按 kind）。
  - `recordLastWords(seat, intent)`：阶段不限但 `pendingLastWords` 须含该 seat；从队列移除；以 `kind:'lastWords'` 追加到 `memory.speeches`（intent 校验同 recordSpeech，但 accusation/stance 目标可为存活者，断言同规则）。
  - `getWinner() -> 'good'|'wolves'|null`：`pendingHunterShot` 存在时返回 null；存活狼 = 0 → `'good'`；否则存活神职(seer|witch|hunter)=0 或存活村民=0 → `'wolves'`；否则 null。`isGameOver() -> boolean`。

- [ ] **Step 1: 写失败测试**

```js
// tests/engine.day.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { mulberry32 } = require('./helpers/rng.js');

const ROLES = ['wolf','wolf','wolf','seer','witch','hunter','villager','villager','villager'];
const EMPTY = { claim: null, accusation: null, stance: null, note: '', text: '' };
function makeEngine(seed = 5) {
  const e = new WW.GameEngine({ rng: mulberry32(seed) });
  e.setup({ humanSeat: null, roles: ROLES });
  return e;
}
function toDiscussion(e) {
  e.beginNight();
  [0,1,2].forEach(s => e.recordWolfVote(s, 8));
  e.resolveWolfKill(); e.recordWitchAction({ action: 'none' });
  e.recordSeerCheck(1);
  e.resolveNight();
  e.recordLastWords(8, EMPTY);       // 首夜死者遗言
  return e.beginDiscussion();
}

test('发言从死者下一位开始，顺序发言，未发言不能投票', () => {
  const e = makeEngine();
  const order = toDiscussion(e);     // 死者 seat8，下一位存活者 seat0
  assert.strictEqual(order[0], 0);
  assert.strictEqual(order.length, 8);
  assert.throws(() => e.beginVote(), /发言|阶段/);
  assert.throws(() => e.recordSpeech(order[1], EMPTY), /发言/);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  assert.strictEqual(e.phase, 'voting');
});

test('平票（2:2）无人出局，票型排序正确', () => {
  const e = makeEngine();
  const order = toDiscussion(e);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  e.recordVote(0, 1); e.recordVote(1, 0);
  e.recordVote(2, 1); e.recordVote(3, 0);
  order.filter(s => s >= 4).forEach(s => e.recordVote(s, null));
  const r = e.resolveVote();
  assert.strictEqual(r.exiledSeat, null);
  assert.deepStrictEqual(r.tally.map(t => [t.seat, t.count]), [[0, 2], [1, 2]]);
  assert.deepStrictEqual(r.tally[0].voters, [1, 3]);
  assert.strictEqual(e.players[0].alive, true);
  assert.strictEqual(e.players[1].alive, true);
});

test('全弃票无人出局，进入下一夜不卡死；第二夜死亡无遗言', () => {
  const e = makeEngine();
  const order = toDiscussion(e);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  order.forEach(s => e.recordVote(s, null));
  const r = e.resolveVote();
  assert.strictEqual(r.exiledSeat, null);
  assert.strictEqual(e.phase, 'exile');
  e.beginNight();
  assert.strictEqual(e.day, 2);
  [0,1,2].forEach(s => e.recordWolfVote(s, 6));
  e.resolveWolfKill(); e.recordWitchAction({ action: 'none' });
  e.recordSeerCheck(7);
  e.resolveNight();
  assert.deepStrictEqual(e.pendingLastWords, []);   // 第二夜死者无遗言
});

test('放逐猎人可开枪；被枪杀者无遗言资格', () => {
  const e = makeEngine();
  // 让猎人 seat5 在白天被投出：
  const order = toDiscussion(e);
  order.forEach(s => e.recordSpeech(s, EMPTY));
  e.beginVote();
  order.filter(s => s !== 5).forEach(s => e.recordVote(s, 5));
  e.recordVote(5, 0);
  const r = e.resolveVote();
  assert.strictEqual(r.exiledSeat, 5);
  assert.deepStrictEqual(e.pendingHunterShot, { seat: 5, kind: 'vote' });
  assert.strictEqual(e.getWinner(), null);
  const shot = e.recordHunterShot(1);
  assert.deepStrictEqual(shot.deaths, [{ seat: 1, causes: ['hunter_shot'] }]);
  assert.strictEqual(e.players[1].alive, false);
  assert.strictEqual(e.getWinner(), null);    // 还剩 2 狼
  assert.deepStrictEqual(e.pendingLastWords, [5]);  // 只有被放逐的猎人有遗言
  e.recordLastWords(5, EMPTY);
  assert.deepStrictEqual(e.pendingLastWords, []);
});

test('胜负优先级：狼全灭 > 屠边', () => {
  const e = makeEngine();
  // 白盒构造：所有狼与所有神职死亡，村民全存活 → 狼全灭判好人胜
  e.players.forEach(p => { if (['wolf','seer','witch','hunter'].includes(p.role)) { p.alive = false; p.revealedRole = p.role; } });
  assert.strictEqual(e.getWinner(), 'good');
  // 反向：狼存活 + 神全灭 → 狼胜
  const e2 = makeEngine();
  e2.players.forEach(p => { if (['seer','witch','hunter'].includes(p.role)) { p.alive = false; p.revealedRole = p.role; } });
  assert.strictEqual(e2.getWinner(), 'wolves');
});

test('猎人枪杀最后一狼立即判好人胜', () => {
  const e = makeEngine();
  // 白盒：猎人 seat5 已死待开枪；存活 = 狼 seat0、预言家3、女巫4、村民6/7/8
  e.players.forEach(p => { p.alive = false; p.revealedRole = p.role; });
  [0,3,4,6,7,8].forEach(s => { e.players[s].alive = true; e.players[s].revealedRole = null; });
  e.pendingHunterShot = { seat: 5, kind: 'vote' };
  assert.strictEqual(e.getWinner(), null);   // 待开枪期间不判胜
  e.recordHunterShot(0);
  assert.strictEqual(e.getWinner(), 'good'); // 最后一狼死亡
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/engine.day.test.js` — Expected: FAIL

- [ ] **Step 3: 实现白天方法**

严格按 Interfaces；投票明细注意 `voters` 排序稳定（按 seat）。

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test` — Expected: 全部 PASS

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: engine day phase — speeches, voting, hunter shot, last words, win conditions

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 6: AI · 怀疑度与夜晚决策

**Files:**
- Create: `js/ai.js`, `tests/helpers/factory.js`, `tests/ai.night.test.js`
- Modify: `tests/helpers/load.js`（追加 `require('../../js/ai.js')`）

**Interfaces:**
- Produces:
  - `WW.AI.computeSuspicion(view, rng = Math.random) -> { [seat]: number }`（0–100；按以下事件累加后 clamp；**不得读取 players[].role**，只用 revealedRole 与 memory）：
    - 被「可信预言家」报查杀 +45；被可信预言家报金水 −20；
    - 预言家对跳：除最先声称者外，每个声称者 +35；若视图本人也是声称者，其他声称者 +60；
    - 今日每被一名不同玩家指认 → +5（单人重复只计一次，封顶 +15）；指认行为本身不加分；
    - 曾支持/站边后来翻牌为狼的死者 +10；曾投票给后来被证明是好人者 +8/次；曾投票给翻牌狼 −15/次；
    - 每座位加 `personality.noise * (rng() - 0.5)`；狼队友不出现在调用方的投票候选中（由调用方排除）。
    - 「可信预言家」判定：本 AI 是预言家则信自己；否则取声称者中「最早声称」的一位。
  - `WW.AI.decideWolfKill(view, rng) -> number|null`：候选 = 存活且非己方狼；威胁分：声称预言家 +50、声称女巫 +35、声称猎人 +10，另加 0–10 的噪声；取最大，2% 概率空刀 null。
  - `WW.AI.decideWitchAction(view, rng) -> { action: 'save'|'poison'|'none', poisonTarget: number|null }`：`seenVictim` 存在且解药在 → 首夜 rng<0.85、其后 rng<0.55 时救；否则毒药在且怀疑度最高的存活者 ≥40、rng<0.6 时毒该人；否则 none。
  - `WW.AI.decideSeerCheck(view, rng) -> number`：存活、非自己、未验过的怀疑度最高者（并列按 rng）。
  - `WW.AI.decideHunterShot(view, rng) -> number|null`：存活者中怀疑度最高者；无候选返回 null。
  - AI 函数**只接收 view 参数**，测试可以断言决策结果对视图信息是合理的。
- `tests/helpers/factory.js` 导出 `makeView(overrides) -> View`，默认值：9 名存活玩家（名字 `P0..P8`）、`day=1`、空 memory、`self` 按参数覆盖。

- [ ] **Step 1: 写失败测试**

```js
// tests/ai.night.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('怀疑度：被可信预言家查杀者最高', () => {
  const v = makeView({
    day: 2,
    memory: {
      speeches: [
        { seat: 2, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 4, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
        { seat: 4, day: 1, kind: 'speech', claim: { role: 'villager', checkTarget: null, checkResult: null }, accusation: { target: 2, strength: 'strong' }, stance: null, note: '', text: '' },
      ], votes: [], deaths: [],
    },
    self: { seat: 0, role: 'villager', personality: 'steady' },
  });
  const susp = WW.AI.computeSuspicion(v, mulberry32(1));
  assert.ok(susp[4] >= 40);
  assert.ok(susp[4] > susp[2] + 20);
});

test('狼人刀口：优先声称预言家的好人，绝不刀队友', () => {
  const v = makeView({
    self: { seat: 0, role: 'wolf', personality: 'aggressive', teammates: [1, 2] },
    memory: { speeches: [
      { seat: 4, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 0, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  const target = WW.AI.decideWolfKill(v, () => 0.5); // 固定中值，避开 2% 空刀判定
  assert.strictEqual(target, 4);
  assert.ok(![0, 1, 2].includes(target));
});

test('女巫：首夜有解药会救人；无解药时按怀疑度下毒', () => {
  const v = makeView({
    self: { seat: 4, role: 'witch', personality: 'steady', witch: { antidoteLeft: true, poisonLeft: true, seenVictim: 7 } },
  });
  const strongRng = () => 0.1;
  assert.deepStrictEqual(WW.AI.decideWitchAction(v, strongRng), { action: 'save', poisonTarget: null });
  const noVictim = makeView({
    self: { seat: 4, role: 'witch', personality: 'steady', witch: { antidoteLeft: false, poisonLeft: true, seenVictim: 7 } },
  });
  noVictim.memory.speeches = [
    { seat: 2, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 6, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
  ];
  assert.deepStrictEqual(WW.AI.decideWitchAction(noVictim, () => 0.1), { action: 'poison', poisonTarget: 6 });
});

test('预言家验人：不重复、不验自己', () => {
  const v = makeView({
    self: { seat: 3, role: 'seer', personality: 'steady', seerChecks: [{ target: 1, isWolf: false, day: 1 }] },
  });
  const t = WW.AI.decideSeerCheck(v, mulberry32(3));
  assert.notStrictEqual(t, 3);
  assert.notStrictEqual(t, 1);
  assert.strictEqual(v.players[t].alive, true);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/ai.night.test.js` — Expected: FAIL

- [ ] **Step 3: 实现 js/ai.js（suspicion + 夜晚四函数）与 factory.js**

注意：AI 的任何函数都不允许访问 view 之外的全局状态；怀疑度只依据 `memory.speeches / votes / deaths / players[].revealedRole`。`makeView` 需把 `self.witch` 默认 `null`、`self.teammates` 默认 `[]`、`self.seerChecks` 默认 `[]`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test` — Expected: 全部 PASS

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: ai suspicion model and night decisions

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 7: AI · 发言模板库与发言生成

**Files:**
- Modify: `js/data.js`（新增 `SPEECH`）与 `js/ai.js`（新增 renderSpeech / decideSpeech / decideLastWords）
- Create: `tests/ai.speech.test.js`（含模板库完整性测试）

**Interfaces:**
- Produces: `WW.DATA.SPEECH` —— 20 个键、每键 ≥6 条中文模板（可含 `{name} {seat} {self} {quote} {role} {day}` 占位符，占位符仅限这 6 种）：
  `idle, accuseStrong, accuseWeak, defend, support, oppose, seerClaimWolf, seerClaimGood, seerCounter, seerDefend, witchClaim, hunterClaim, villagerClaim, pass, votePush, wolfDeflect, quotePlayer, lastWordsGeneric, lastWordsSeer, lastWordsHunter`
- Produces: `WW.AI.renderSpeech(view, intent, rng) -> string`（按 intent 选主模板池： accusation→accuseStrong/Weak；claim seer→seerClaimWolf/Good；…；填充占位符，`{seat}` 用目标座位号+1；15% 概率追加本角色性格的 `flavors` 一条；若 memory 中「最近一条别人发言」的 note 非空且 rng<0.15 抽出，再以 `quotePlayer` 模板附加引用，`{quote}` 截断 50 字）。
- Produces: `WW.AI.decideSpeech(view, rng) -> SpeechIntent`（含 text；优先级）：
  1. 我是预言家、已有狼查杀、且本局尚未声称预言家 → 声称预言家并报最近一条查杀（`seerClaimWolf`）。
  2. 我是预言家、他人已声称预言家 → 对跳（`seerCounter`，claim 仍为 seer 并报验人）。
  3. 我是狼、本局未声称过、场上尚无预言家声称、day≤2、rng<0.4 → 悍跳：rng<0.5 时给一名存活好人发查杀（frame），否则给一名存活狼队友发金水。
  4. 今日被指认 ≥1 次：女巫且 rng<0.5 → 跳女巫；猎人且 rng<0.6 → 跳猎人；否则辩解（`defend`）。
  5. 场上有预言家声称且说话者相信 → `support` 站边（stance support）；否则 `oppose`（概率 rng<0.7，否则落入 6）。
  6. 按性格 `accuseChance` 指控当前怀疑度最高的存活者（强度按 `strongBias`），狼人排除队友。
  7. 否则首日无信息 `idle`，其余 `pass`。
  返回 `{ claim, accusation, stance, note: '', text }`。
- Produces: `WW.AI.decideLastWords(view, rng) -> SpeechIntent`：预言家未声称过 → `lastWordsSeer` 报验人（claim seer）；猎人 → `lastWordsHunter`；其余 `lastWordsGeneric`；可附带对最高怀疑者的指控。
- 模板数据测试：20 个键都有 ≥6 条；占位符合法；`quotePlayer` 必含 `{quote}`。

- [ ] **Step 1: 写失败测试**

```js
// tests/ai.speech.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('模板库：20 个情境各 ≥6 条且占位符合法', () => {
  const { SPEECH } = WW.DATA;
  const keys = ['idle','accuseStrong','accuseWeak','defend','support','oppose','seerClaimWolf','seerClaimGood','seerCounter','seerDefend','witchClaim','hunterClaim','villagerClaim','pass','votePush','wolfDeflect','quotePlayer','lastWordsGeneric','lastWordsSeer','lastWordsHunter'];
  keys.forEach(k => {
    assert.ok(Array.isArray(SPEECH[k]) && SPEECH[k].length >= 6, `模板池过小: ${k}`);
    SPEECH[k].forEach(t => {
      [...t.matchAll(/\{(\w+)\}/g)].forEach(m => {
        assert.ok(['name','seat','self','quote','role','day'].includes(m[1]), `${k} 非法占位符 ${m[1]}`);
      });
    });
  });
  assert.ok(SPEECH.quotePlayer.every(t => t.includes('{quote}')));
});

test('预言家验到狼后跳预言家并报查杀', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'seer', personality: 'steady', seerChecks: [{ target: 3, isWolf: true, day: 1 }] },
  });
  const intent = WW.AI.decideSpeech(v, mulberry32(1));
  assert.strictEqual(intent.claim.role, 'seer');
  assert.strictEqual(intent.claim.checkTarget, 3);
  assert.strictEqual(intent.claim.checkResult, 'wolf');
  assert.ok(intent.text.length > 0);
  assert.ok(!intent.text.includes('{'));
});

test('狼人悍跳：不报队友查杀，只发金水或诬陷好人', () => {
  const v = makeView({
    day: 1,
    self: { seat: 0, role: 'wolf', personality: 'aggressive', teammates: [1, 2] },
  });
  const intent = WW.AI.decideSpeech(v, () => 0.1); // 恒 0.1 必然进入悍跳分支
  assert.ok(intent.claim && intent.claim.role === 'seer', '应触发悍跳');
  if (intent.claim.checkResult === 'wolf') {
    assert.ok(![0, 1, 2].includes(intent.claim.checkTarget), '不能给队友发查杀');
  } else {
    assert.ok([1, 2].includes(intent.claim.checkTarget), '金水只能发给队友');
  }
  assert.ok(intent.text.length > 0 && !intent.text.includes('{'));
});

test('引用玩家原话：quotePlayer 模板包含原话', () => {
  const v = makeView({
    self: { seat: 0, role: 'villager', personality: 'steady' },
    memory: { speeches: [
      { seat: 8, day: 1, kind: 'speech', claim: null, accusation: null, stance: null, note: '我是猎人，别乱投', text: '我是猎人，别乱投' },
    ], votes: [], deaths: [] },
  });
  const text = WW.AI.renderSpeech(v, { claim: null, accusation: null, stance: null, note: '', text: '' }, () => 0.01);
  assert.ok(text.includes('我是猎人，别乱投'));
});
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test tests/ai.speech.test.js` — Expected: FAIL

- [ ] **Step 3: 写模板内容与实现**

模板内容要求（写作标准）：引用真实座位/人名占位、语气自然、符合角色处境；每池 ≥6 条；`quotePlayer` ≥6 条且都含 `{quote}`。建议按情境写作示例——`seerClaimWolf`：「我是预言家，昨晚验的 {seat} 号 {name}，查杀，没得洗。」；`accuseWeak`：「{seat} 号 {name} 发言太飘，我先记一笔。」；`defend`：「{name} 上来就踩我，我倒是想问问你什么身份。」。实现 `renderSpeech` 时统一 `fill(tpl, vars)` 替换全部占位符并断言无残留花括号。

- [ ] **Step 4: 运行测试确认通过**

Run: `npm test` — Expected: 全部 PASS

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: ai speech system with 20-context template library

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 8: AI · 投票决策

**Files:**
- Modify: `js/ai.js`
- Create: `tests/ai.vote.test.js`

**Interfaces:**
- Produces: `WW.AI.decideVote(view, rng) -> number|null`：
  - 非狼：以 `computeSuspicion` 为准；先按性格 `abstainChance` 判弃票（null）；否则投存活、非自己的最高怀疑者（并列 rng 选择）。
  - 狼：候选 = 存活非队友；评分 = 声称预言家 +40、声称女巫 +20、今日被公开指认次数×15；取最高（并列 rng）；2% 概率弃票。绝不投队友。
  - 若所有候选怀疑度极低（<5）且非狼，仍投最高者（避免全员无意义弃票）。

- [ ] **Step 1: 写失败测试**

```js
// tests/ai.vote.test.js
const test = require('node:test');
const assert = require('node:assert');
const WW = require('./helpers/load.js');
const { makeView } = require('./helpers/factory.js');
const { mulberry32 } = require('./helpers/rng.js');

test('村民跟随可信预言家投查杀目标', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'villager', personality: 'steady' },
    memory: { speeches: [
      { seat: 2, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 4, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  assert.strictEqual(WW.AI.decideVote(v, () => 0.5), 4);
});

test('狼人投票绝不指向队友，优先声称预言家的好人', () => {
  const v = makeView({
    day: 2,
    self: { seat: 0, role: 'wolf', personality: 'aggressive', teammates: [1, 2] },
    memory: { speeches: [
      { seat: 4, day: 1, kind: 'speech', claim: { role: 'seer', checkTarget: 0, checkResult: 'wolf' }, accusation: null, stance: null, note: '', text: '' },
    ], votes: [], deaths: [] },
  });
  const t = WW.AI.decideVote(v, () => 0.5);
  assert.strictEqual(t, 4);
});

test('弃票概率由性格控制', () => {
  const v = makeView({ self: { seat: 0, role: 'villager', personality: 'silent' } });
  assert.strictEqual(WW.AI.decideVote(v, () => 0.01), null);  // silent abstainChance=0.1
  assert.notStrictEqual(WW.AI.decideVote(v, () => 0.5), null);
});
```

- [ ] **Step 2: 运行确认失败 → 实现 → 通过**

Run: `node --test tests/ai.vote.test.js` — Expected: 先 FAIL 后 PASS

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "feat: ai voting strategy

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 9: 全 AI 自动对局 Harness 与 100 局 Fuzz

**Files:**
- Create: `tests/helpers/autoplay.js`, `tests/gameflow.test.js`

**Interfaces:**
- Produces: `playGame(seed) -> { winner: 'good'|'wolves', day, engine }`：以 `mulberry32(seed)` 建 Engine（`humanSeat: null`），循环执行与 main.js 相同的编排（全部座位用 AI 决策）：
  1. `beginNight` → 每个存活狼 `decideWolfKill` → `recordWolfVote` → `resolveWolfKill`；
  2. 女巫存活 → `decideWitchAction` → `recordWitchAction`；预言家存活 → `decideSeerCheck` → `recordSeerCheck`；
  3. `resolveNight` → 若有 `pendingHunterShot`，猎人视图 `decideHunterShot` → `recordHunterShot`；
  4. `getWinner()` 非空 → 结束；否则依次 `decideLastWords` → `recordLastWords`（按 `pendingLastWords`）；
  5. `beginDiscussion` → 每人 `decideSpeech` → `recordSpeech`；
  6. `beginVote` → 每个存活者 `decideVote` → `recordVote` → `resolveVote`；
  7. 处理 `pendingHunterShot`（`decideHunterShot`）与遗言；`getWinner()` 非空 → 结束；否则回到 1。
  防御：day > 30 抛 `Error('对局未终止')`。
- 测试：seed 1–100 全部正常结束；两者阵营都出现胜者。

- [ ] **Step 1: 写测试（依赖 harness）**

```js
// tests/gameflow.test.js
const test = require('node:test');
const assert = require('node:assert');
const { playGame } = require('./helpers/autoplay.js');

test('100 局种子化全 AI 对局：全部终止、两种阵营均可获胜', () => {
  const winners = new Set();
  for (let seed = 1; seed <= 100; seed++) {
    const r = playGame(seed);
    assert.ok(['good', 'wolves'].includes(r.winner), `seed ${seed}`);
    assert.ok(r.day <= 25, `seed ${seed} day=${r.day}`);
    winners.add(r.winner);
  }
  assert.deepStrictEqual([...winners].sort(), ['good', 'wolves']);
});
```

- [ ] **Step 2: 实现 harness，运行**

Run: `node --test tests/gameflow.test.js` — Expected: PASS。若某阵营 100 局全胜或对局卡死，按 Interfaces 中的阈值微调 AI（`decideWitchAction` 概率、狼刀威胁分、怀疑度权重），**不得修改测试断言来掩盖卡死**。

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "test: autoplay harness and 100-game fuzz

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 10: UI · 页面骨架、天空与菜单

**Files:**
- Create: `index.html`, `css/style.css`, `js/ui.js`, `js/main.js`（最小 stub）

**Interfaces:**
- Produces: `WW.UI.init(handlers)`（handlers: `{ onStart }`）；`WW.UI.showScreen('menu'|'game'|'gameover')`；`WW.UI.setPhase({ day, phase, aliveCount })`；`WW.UI.sound = { init(), toggle(), play(name), muted }`（本任务只做空实现，Task 16 填充合成音）。
- HTML 结构（id 是后续任务与 main.js 的契约，不得改名）：

```html
<div id="sky"><div id="stars"></div><div id="moon"></div><div class="fog f1"></div><div class="fog f2"></div></div>
<header id="topbar" class="hidden">
  <span id="phase-day">第 1 夜</span><span id="alive-count"></span>
  <button id="btn-identity" class="btn-icon">身份</button>
  <button id="btn-log" class="btn-icon">羊皮卷</button>
  <button id="btn-sound" class="btn-icon">音效</button>
  <button id="btn-speed" class="btn-icon hidden">加速</button>
  <button id="btn-skip" class="btn-icon hidden">直接看结局</button>
</header>
<section id="menu-screen" class="screen active">
  <h1 class="game-title">月蚀狼人杀</h1>
  <p class="game-subtitle">九个灵魂，一轮血月。找出他们，或者被他们找到。</p>
  <button id="btn-start" class="btn btn-gold">开始游戏</button>
  <details id="how-to-play" class="panel"><summary>玩法说明</summary><div id="howto-body"></div></details>
</section>
<section id="game-screen" class="screen">
  <div id="table-wrap"><div id="seat-ring"></div><div id="table-center"><div id="stage-text"></div></div></div>
  <aside id="scroll-panel" class="parchment hidden"><div id="log-list"></div></aside>
  <div id="action-panel"></div>
</section>
<div id="overlay" class="hidden"><div id="overlay-card"></div></div>
<section id="gameover-screen" class="screen"></section>
<script src="js/data.js"></script><script src="js/engine.js"></script><script src="js/ai.js"></script><script src="js/ui.js"></script><script src="js/main.js"></script>
```

- CSS 本任务交付：`:root` 色板变量（Global Constraints 数值）、reset、`.screen/.active`、`#sky` 夜空渐变、`.star` 闪烁动画、`#moon` 血月渐变 + 呼吸光晕、`.fog` 模糊漂移动画、`.game-title` 金色衬线大标题、`.btn/.btn-gold`、`.panel`、`.hidden`、`#topbar` 基础布局、`details` 样式。
- `js/main.js` stub：`DOMContentLoaded` 后 `WW.UI.init({ onStart: () => WW.UI.showScreen('game') })`。

- [ ] **Step 1: 写 index.html 与 CSS 基础**

按上面的 DOM 契约实现；星空在 `UI.init()` 时用 JS 生成 80 个 `.star`（随机位置/大小/延迟）；菜单文案与玩法说明（列出 5 角色说明、昼夜流程、结构化发言说明）。

- [ ] **Step 2: 实现 UI 骨架与 stub main**

`showScreen` 切换 `.screen.active` 与 topbar 显隐；`setPhase` 填充 `#phase-day`（`第 N 夜`/`第 N 天`，白天用「第 N 天 · 议事」）与存活数。

- [ ] **Step 3: 浏览器手动验收**

打开 `file:///g:/project/claude_code/first_demo/index.html`：血月与星空可见、薄雾漂移、标题金字、点击「开始游戏」切到空的对局屏、控制台无报错。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: page shell, night sky, menu screen

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 11: UI · 环形座位、身份卡、羊皮卷

**Files:**
- Modify: `js/ui.js`, `css/style.css`, `js/main.js`（stub 提供演示入口注释）

**Interfaces:**
- Produces: `WW.UI.renderTable(view)`；`WW.UI.showRoleReveal(view) -> Promise<void>`（翻牌动画 + 继续按钮 resolve）；`WW.UI.setSpectator(view)`（揭示所有身份、显示 `#btn-speed`/`#btn-skip`）；`WW.UI.log(entry, kind='public')`（`entry = { day, type, text }`，`kind='private'` 加「密」样式）；`WW.UI.showEventBanner(text) -> Promise<void>`。
- 座位渲染：9 个 `.seat` 环形定位（椭圆百分比坐标，人类座位固定正下方），含 `.avatar`（名字首字）、`.nameplate`（`{{seat+1}}号 · {{name}}`）、状态类 `human/dead/teammate(仅狼视图渲染时传入)/speaking/targetable`；死者加身份 `.role-badge`（`revealedRole` 中文名）。玩家座位金边 + 「你」标识。
- 羊皮卷：`#btn-log` 切换 `#scroll-panel`；条目按天分组，发言含意图摘要 chips（`.chip`：跳预言家/指控 X/支持 X/反对 X/补充原话）。
- 身份卡：`#btn-identity` 打开 `#overlay` 内的身份卡（角色名、阵营色、技能描述、私密信息区：预言家验人记录 / 女巫药水 / 狼队友 / 猎人说明），点击遮罩关闭。
- UI 需保存最近一次 view（`lastView`）供身份卡、日志使用。

- [ ] **Step 1: 实现座位环与翻牌**

椭圆布局用椭圆参数方程：中心 (50%, 50%)，半径 (40%, 40%)，9 席 40° 间隔，人类席位固定角度 90°（正下方），其余按 `(seat - humanSeat + 9) % 9` 顺时针排布；气泡位置按上下半区加 `.above/.below`。

- [ ] **Step 2: 实现身份卡、日志与 CSS 质感**

羊皮纸面板：`--parchment` 底 + 深棕文字 + 内侧阴影；座位牌用暗色毛玻璃 + 金边；死亡加灰化、裂纹渐变、身份徽章盖印动画。

- [ ] **Step 3: 浏览器手动验收（console 造数据）**

打开页面 → console：

```js
const e = new WW.GameEngine(); e.setup({humanSeat: 0});
WW.UI.showScreen('game');
WW.UI.setPhase({day:1, phase:'night', aliveCount:9});
WW.UI.renderTable(e.getViewFor(0));
WW.UI.showRoleReveal(e.getViewFor(0));
```

预期：9 个座位环形排布、你在正下方金边、翻牌显示你的身份与私密信息、console 无错。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: seat ring, role reveal card, parchment log

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 12: UI · 夜晚演出与角色操作面板

**Files:**
- Modify: `js/ui.js`, `css/style.css`

**Interfaces:**
- Produces（全部返回 Promise，resolve 即玩家已操作）：
  - `WW.UI.playNightTransition(day) -> Promise<void>`（「天黑请闭眼」全屏过场 ~1.2s）
  - `WW.UI.playDawnTransition(deaths, view) -> Promise<void>`（「天亮了」+ 逐个展示死亡卡片与身份（从 `view.players[seat].revealedRole` 取）；无死者显示「昨夜的村庄异常平静」；`view` 为结算后的 `engine.getViewFor(humanSeat)`）
  - `WW.UI.askWolfKill(view, suggestedSeats) -> Promise<number|null>`：玩家为狼时调用；队友座位金边+狼徽标记，suggestedSeats 加 `.suggested` 提示；点选存活好人 → 高亮 → 确认；提供「空刀」按钮。返回目标 seat 或 null。
  - `WW.UI.askWitchAction(view) -> Promise<{action, poisonTarget}>`：显示「今夜被袭击的是 X 号」；按钮：使用解药（无解药/无被刀者禁用）、使用毒药→进入点选目标、不使用。
  - `WW.UI.askSeerCheck(view) -> Promise<number>`：点选存活玩家（已验过者禁用标记）→ 确认。
  - `WW.UI.showSeerResult(targetSeat, isWolf) -> Promise<void>`：私密翻牌结果卡（「{X}号 是 狼人/好人」）→ 关闭按钮。
  - `WW.UI.delay(ms) -> Promise<void>`（尊重加速倍率与 reduced-motion）
- 夜晚过场动画：深蓝遮罩 + 雾气加深，依次播放简短意象（狼影 / 药瓶微光 / 天眼），每次 1–2s，纯 CSS。

- [ ] **Step 1: 实现夜晚过场与黎明演出**
- [ ] **Step 2: 实现三个角色操作面板（Promise 化）**
- [ ] **Step 3: 浏览器手动验收**

console：

```js
const e = new WW.GameEngine(); e.setup({humanSeat: 0, humanRole: 'wolf'});
WW.UI.renderTable(e.getViewFor(0));
e.beginNight();
const r = await WW.UI.askWolfKill(e.getViewFor(0), [3]);
console.log('chosen', r);
```

分别用 `humanRole: 'wolf' | 'witch' | 'seer'` 检查面板与返回值；`await WW.UI.playNightTransition(1)`、`await WW.UI.playDawnTransition([{seat: 4, causes: ['wolf']}], e.getViewFor(0))` 观察演出。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: night transitions and role action panels

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 13: UI · 白天发言、结构化发言面板与遗言

**Files:**
- Modify: `js/ui.js`, `css/style.css`

**Interfaces:**
- Produces:
  - `WW.UI.showSpeech(seat, text, summary) -> Promise<void>`：座位气泡打字机效果（约 40ms/字，加速时缩短），完成后停留 0.8s 再 resolve；`summary` 为 null 或意图对象（渲染 chips）。
  - `WW.UI.askSpeech(view) -> Promise<SpeechIntent>`：结构化面板：
    - 声明身份下拉（无 / 预言家 / 女巫 / 猎人 / 村民）；选预言家时追加「查验结果」行：目标下拉 + 狼人/好人；
    - 态度行：目标下拉（存活玩家）+ 单选（强烈怀疑 / 有点怀疑 / 支持站边 / 反对 / 不表态）；
    - 补充文字输入（maxlength=50，占位文案「补一句你想说的话（可选）」）；
    - 按钮：`过`（返回全空 intent）与 `发言`。
    - 返回结构严格符合 SpeechIntent（`note` 进 note、`text` 同 note）。
  - `WW.UI.askLastWords(view) -> Promise<SpeechIntent>`（复用 askSpeech 面板，标题「遗言」）
  - `WW.UI.highlightSpeaker(seat)`、`WW.UI.clearSpeaker()`（内部也可由 showSpeech 处理）
- 发言面板需展示「你的私密信息」缩影（预言家验人记录/狼队友），帮助发言。

- [ ] **Step 1: 实现打字机气泡与高亮**
- [ ] **Step 2: 实现结构化发言面板与遗言面板**
- [ ] **Step 3: 浏览器手动验收**

console 用引擎走一轮：`await WW.UI.showSpeech(3, '我是预言家，昨晚验的 6 号，查杀。', {claim:{role:'seer'}})` 检查打字效果；`const intent = await WW.UI.askSpeech(e.getViewFor(0)); console.log(intent)` 检查面板组合返回结构。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: day discussion UI with structured speech panel

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 14: UI · 投票、放逐、猎人开枪与结算屏

**Files:**
- Modify: `js/ui.js`, `css/style.css`

**Interfaces:**
- Produces（全部 Promise）：
  - `WW.UI.askVote(view) -> Promise<number|null>`：存活玩家点选（含自己禁选）+ 弃票按钮。
  - `WW.UI.showVoteRound(votes) -> Promise<void>`：`votes = [{from, to}]` 逐票展示（飘字 + 高亮），间隔 ~250ms。
  - `WW.UI.showVoteResult(tally, exiledSeat) -> Promise<void>`：票数榜（`.tally-line`，含投票者小字）；`exiledSeat === null` 显示「平票 / 无人出局，进入黑夜」。
  - `WW.UI.showExile(seat, role) -> Promise<void>`：放逐演出（座位灰化 + 身份盖印）。
  - `WW.UI.askHunterShot(view) -> Promise<number|null>`：枪口点选 + 「不开枪」。
  - `WW.UI.showHunterShot(shooterSeat, targetSeat) -> Promise<void>`：枪响演出（屏幕闪白 + 目标灰化）。
  - `WW.UI.showPlayerDeath(seat) -> Promise<void>`：人类玩家死亡后的全屏提示（「你已出局，进入观战」+ 落败/继续观战按钮），resolve 后才调用 `setSpectator`。
  - `WW.UI.showGameOver({ winner, reason, players }) -> Promise<void>`：`players = [{seat, name, role, alive}]` 全场身份网格；胜方标题（好人胜「晨光驱散了狼影」/狼人胜「血月高悬，村庄陷落」）；失败/胜利配色；「再来一局」按钮（`location.reload()`）。

- [ ] **Step 1: 实现投票与票型展示**
- [ ] **Step 2: 实现放逐/猎人/结算演出**
- [ ] **Step 3: 浏览器手动验收**

console 调用 `askVote`、`showVoteRound`、`showVoteResult`、`showExile`、`showHunterShot`、`showGameOver` 各一次，检查交互与动效、身份网格完整。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: voting, exile, hunter shot and game over screens

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 15: 编排 main.js（完整人机流程 + 观战）

**Files:**
- Modify: `js/main.js`（完整实现替换 stub）

**Interfaces:**
- Consumes: Task 3–9 的引擎与 AI；Task 10–14 的 UI。
- Produces: 完整游戏循环；支持调试参数 `?role=wolf|seer|witch|hunter|villager`（仅在给 `setup` 传 `humanRole` 时使用）。
- 关键编排顺序（**这是游戏流程的权威定义**）：
  1. 菜单「开始」→ `new GameEngine()`、`setup({ humanRole: 调试参数 })` → `showRoleReveal(view)`；
  2. 夜晚：`setPhase` 夜 → `playNightTransition(day)` → `beginNight` → 狼：人狼用 `askWolfKill`（附 AI 队友建议 `decideWolfKill` 结果），其余记录 AI 票 → `resolveWolfKill` → 女巫存活：人用 `askWitchAction` 否则 AI → `recordWitchAction` → 预言家存活：人用 `askSeerCheck` + `showSeerResult` 否则 AI → `recordSeerCheck` → `resolveNight` → `playDawnTransition(deaths, view)`；
  3. 有 `pendingHunterShot` → 人用 `askHunterShot` 否则 `decideHunterShot` → `recordHunterShot` → `showHunterShot`；
  4. `isGameOver()` → 结算，结束；否则处理 `pendingLastWords`（人用 `askLastWords`，否则 `decideLastWords`）并 `recordLastWords`；
  5. **死亡门控**：若人类已死且尚未观战 → `await showPlayerDeath(humanSeat)` → `setSpectator(getSpectatorView())`，此后所有决策走 AI；
  6. 白天：`beginDiscussion` 逐人 `showSpeech`（人用 `askSpeech` 并记录）→ `beginVote` → 收集投票（存活者每人都要投：人用 `askVote`，AI 用 `decideVote`）→ `showVoteRound` → `resolveVote` → `showVoteResult`（exiled 时 `showExile`）；
  7. 有 `pendingHunterShot` → 同上开枪流程 → `isGameOver()` → 结算，结束；否则处理 `pendingLastWords` 并记录；
  8. 死亡门控同上（人类在白天被放逐时在此生效）；然后回到第 2 步。
- **人类死亡门控细则**：任何「询问人类」之前都先检查该角色存活；观战后动画用 `UI.delay()` 缩短节奏；`#btn-speed` 切换 1×/3×；`#btn-skip` 立刻用静默循环（同 autoplay 的调用序列、不 await 动画）跑完剩余对局再 `showGameOver`；
- 结算：`showGameOver({ winner, reason, players })`；`reason`：好人胜「所有狼人已被放逐」；狼人胜按存活状态「神职全部阵亡」或「村民全部阵亡」；
- 每次公开事件与发言调用 `WW.UI.log(entry)`；私密信息用 `kind='private'` 记入羊皮卷。

- [ ] **Step 1: 实现 main.js 全流程（含人类死亡门控与观战）**
- [ ] **Step 2: 手动完整对局 1：`?role=wolf`**

打开 `file:///.../index.html?role=wolf`，完整打完：确认夜晚刀人面板、队友建议、白天发言面板、投票、AI 发言与票型、结算；console 无报错。

- [ ] **Step 3: 手动完整对局 2：`?role=villager`，并测试死亡观战**

确认村民夜间只需看氛围过场；若被 AI 杀死，确认出现「你已出局」相关呈现、`加速` 与 `直接看结局` 按钮出现且能推进到结算。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: full game orchestration with spectator mode

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 16: 音效合成与视觉打磨

**Files:**
- Modify: `js/ui.js`, `css/style.css`

**Interfaces:**
- Produces: `WW.UI.sound` 完整实现：`init()`（首次用户手势创建 `AudioContext`）、`toggle()`、`muted`、`play(name)`，`name ∈ {click, flip, vote, death, shot, dawn, night, win, lose}`；夜晚低频 drone（`night` 时 start，`dawn` 时停）。`#btn-sound` 显示开/静音状态。
- 打磨清单：
  - 按钮悬停/按下微光；`.chip` 入场动画；
  - 月亮呼吸光晕、星点闪烁错峰、薄雾漂移速度；
  - `prefers-reduced-motion: reduce` 下关闭大气动效与打字机（瞬时显示）；
  - 响应式：`@media (max-width: 1024px)` 缩小座位与字号，`#game-screen` 保底宽 960px 可横向滚动；
  - 昼夜调色：`body.is-night` / `body.is-day` 切换背景与面板色调，过场 1.2s 缓动。

- [ ] **Step 1: 实现音效模块并接入各 UI 事件**（点击/翻牌/投票/死亡/枪响/黎明/胜负）
- [ ] **Step 2: 应用打磨清单与 Reduced Motion**
- [ ] **Step 3: 浏览器手动验收**

打开页面先点任意按钮后才应有声音（自动播放策略）；音效开关即时生效；模拟 reduced-motion（DevTools → Rendering → emulate）确认大动效关闭且游戏可玩。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: synthesized audio and visual polish

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 17: 最终 E2E 验收、README 与缺陷收尾

**Files:**
- Modify: `README.md`（完善：简介、玩法、运行方式、测试命令、调试参数、规则摘要）
- Create: `docs/screenshots/`（验收截图，已 gitignore）

**验收清单（用浏览器逐项执行并记录）**：

1. 双击 `index.html`（file://）可玩，断网可玩，console 无报错。
2. 分别以 `?role=wolf / seer / witch / hunter / villager` 开局：对应夜晚面板正确、技能规则正确（女巫单药、猎人禁枪规则、查验私密）。
3. 完整打一局到结算（至少一次好人胜、一次狼人胜可借助加速/多次开局），结算屏显示全场身份且「再来一局」可用。
4. AI 发言至少一次引用真实对局事件（人名/死亡/投票），且不同性格语气可感知。
5. 玩家「指控某 AI」后，该 AI 后续发言出现辩解/反击；玩家宣称身份后 AI 反应发生变化。
6. 玩家死亡后自动进入观战，`加速` 与 `直接看结局` 均可用且不卡死。
7. 昼夜切换、翻牌、死亡、投票、开枪、结算动效可见；音效开关有效；窗口 1280×720 与 1920×1080 均布局正常。

- [ ] **Step 1: 用浏览器自动化（browser-use 技能）跑上述清单并截图存档**
- [ ] **Step 2: 修复发现的问题（回到对应逻辑任务补测试，UI 问题直接修）**
- [ ] **Step 3: 全量测试 `npm test` 全部通过**
- [ ] **Step 4: 完善 README 并提交**

```bash
git add -A
git commit -m "docs: readme and final e2e fixes

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```
