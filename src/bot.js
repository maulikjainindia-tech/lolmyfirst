import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mineflayer from 'mineflayer';
import { pathfinder, Movements, goals } from 'mineflayer-pathfinder';
import { Vec3 } from 'vec3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadConfig() {
  const configPath = path.join(__dirname, '..', 'config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(
      'Missing config.json. Copy config.example.json to config.json and fill in your server settings.'
    );
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw);
}

function formatTeleport(commandTemplate, coords) {
  return commandTemplate
    .replace('{x}', coords.x)
    .replace('{y}', coords.y)
    .replace('{z}', coords.z);
}

const config = loadConfig();

const bot = mineflayer.createBot({
  host: config.host,
  port: config.port,
  username: config.username,
  password: config.password || undefined,
  version: config.version || undefined
});

bot.loadPlugin(pathfinder);

let looping = false;

bot.on('spawn', () => {
  const defaultMovements = new Movements(bot);
  bot.pathfinder.setMovements(defaultMovements);
  if (!looping) {
    looping = true;
    runLoop().catch((error) => {
      bot.chat(`Loop error: ${error.message}`);
      console.error(error);
      looping = false;
    });
  }
});

bot.on('error', (err) => {
  console.error('Bot error', err);
});

bot.on('kicked', (reason) => {
  console.error('Bot kicked', reason);
});

async function runLoop() {
  while (looping) {
    await teleportTo(config.ironPickup.coords);
    await collectIronFromChest();
    for (const target of config.villagerTrading.targets) {
      await teleportTo(target);
      await tradeWithVillager();
    }
    await delay(config.loopDelayMs);
  }
}

async function teleportTo(coords) {
  const command = formatTeleport(config.teleportCommand, coords);
  bot.chat(command);
  await waitForPosition(coords, 5000);
}

async function collectIronFromChest() {
  if (!config.ironPickup.chestCoords) {
    return;
  }
  const chestPos = new Vec3(
    config.ironPickup.chestCoords.x,
    config.ironPickup.chestCoords.y,
    config.ironPickup.chestCoords.z
  );
  const chestBlock = bot.blockAt(chestPos);
  if (!chestBlock) {
    bot.chat('Chest not found at configured location.');
    return;
  }
  const chest = await bot.openChest(chestBlock);
  try {
    const item = bot.registry.itemsByName[config.ironPickup.ironItemName];
    if (!item) {
      bot.chat(`Unknown item: ${config.ironPickup.ironItemName}`);
      return;
    }
    const available = chest
      .containerItems()
      .filter((stack) => stack.name === config.ironPickup.ironItemName)
      .reduce((sum, stack) => sum + stack.count, 0);
    if (available > 0) {
      await chest.withdraw(item.id, null, available);
    }
  } finally {
    chest.close();
  }
}

async function tradeWithVillager() {
  const villager = bot.nearestEntity(
    (entity) => entity.name === 'villager' && entity.position.distanceTo(bot.entity.position) < 8
  );
  if (!villager) {
    bot.chat('No villager nearby to trade with.');
    return;
  }
  await bot.pathfinder.goto(
    new goals.GoalNear(villager.position.x, villager.position.y, villager.position.z, 2)
  );
  const tradeWindow = await bot.openVillager(villager);
  const trades = tradeWindow.trades || [];
  const targetTradeIndex = trades.findIndex((trade) => {
    if (!trade.inputItem1 || trade.inputItem1.name !== config.villagerTrading.tradeItemName) {
      return false;
    }
    if (!config.villagerTrading.tradeOutputItemName) {
      return true;
    }
    return trade.outputItem && trade.outputItem.name === config.villagerTrading.tradeOutputItemName;
  });
  if (targetTradeIndex === -1) {
    bot.chat('No trade found that uses the configured item.');
    tradeWindow.close();
    return;
  }
  const trade = trades[targetTradeIndex];
  const itemName = config.villagerTrading.tradeItemName;
  const available = countInventoryItem(itemName);
  const perTrade = trade.inputItem1.count;
  const tradeLimit = Number.isFinite(config.villagerTrading.tradeItemCount)
    ? config.villagerTrading.tradeItemCount
    : Infinity;
  const maxTrades = Math.min(
    trade.maxTradeUses - trade.tradeUses,
    Math.floor(available / perTrade),
    Math.floor(tradeLimit / perTrade)
  );
  for (let i = 0; i < maxTrades; i += 1) {
    await tradeWindow.trade(targetTradeIndex, 1);
  }
  tradeWindow.close();
}

function countInventoryItem(itemName) {
  return bot.inventory.items().filter((item) => item.name === itemName).reduce((sum, item) => sum + item.count, 0);
}

async function waitForPosition(coords, timeoutMs) {
  const target = new Vec3(coords.x, coords.y, coords.z);
  const start = Date.now();
  while (bot.entity.position.distanceTo(target) > 1) {
    if (Date.now() - start > timeoutMs) {
      return;
    }
    await delay(250);
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
