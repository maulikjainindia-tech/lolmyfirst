# Mineflayer Trader Bot

This project scaffolds a Mineflayer bot that teleports to configured coordinates, grabs iron, trades iron for emeralds with villagers, and loops the workflow across multiple villagers.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example configuration and edit it:

   ```bash
   cp config.example.json config.json
   ```

3. Update `config.json` with your server details, teleport command format, coordinates, and trading items (iron -> emeralds by default). Add nine villager coordinates in `villagerTrading.targets`.

## Run

```bash
npm start
```

## How it trades iron -> emeralds

Configure villagers that have a trade requiring iron ingots and producing emeralds. The bot will look for that trade near each configured villager target coordinate and execute it until it runs out of iron or the trade is exhausted.

## Notes

- Teleporting relies on the bot having permission to run the configured `/tp` command.
- The bot expects a chest at the configured iron pickup coordinates and withdraws as much iron as possible before visiting villagers. If you use a different source, adjust `collectIronFromChest` in `src/bot.js`.
- Trading uses the first villager trade that consumes the configured item name (and the configured output item if set) near each target coordinate.
