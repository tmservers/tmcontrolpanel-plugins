# Scoreboard

A custom scoreboard that opens with the game's scoreboard key (Tab) and at the end of rounds. It shows player ranks with medal colors for the top three, country flags, club tags and nicknames. Depending on the game mode, rows show points or times, best times in points modes, round points and custom points supplied by the mode. In reverse cup, the points show LC for players on their last chance, E for eliminated players and a dash for spectators. Icons mark spectators and disconnected players, and in reverse cup also eliminated players and those on their last chance.

Players are listed in two columns that alternate: first place on the left, second on the right, and so on. In teams modes, each team gets its own column, headed by the team name in its color, and the header shows the team score. The header shows the map name and its author, and the game mode with round or warm-up progress, the points limit and the player count. Clicking a row spectates that player.

While the plugin is enabled, the game's own scoreboard (`Race_ScoresTable`) is always hidden so only this one shows. It comes back when the plugin is disabled or uninstalled.

Settings include the width and height.

A first-party TMControlPanel plugin. Permissions:

- `ui`: shows the scoreboard on players' screens.
