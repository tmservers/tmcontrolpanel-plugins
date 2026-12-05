# Local Leaderboard

A widget that lists the server's local records for the current map, fastest first. These are the stored best times per player on this server. It works in every game mode.

The list loads when the plugin starts and on every map change, and updates live when a player improves their time. You can set how many records are shown (1-100) and the header title in the plugin settings. The widget slides off the left of the screen while you drive and comes back when you stop.

While it runs, the plugin hides the game's own records widget (`Race_Record`), which sits in the same spot. Turn off "Hide the game's records widget" in the settings to keep it. The widget comes back when the plugin is disabled or uninstalled.

A first-party TMControlPanel plugin. Permissions:

- `ui`: shows the widget on the players' screens.
- `records:read`: reads the stored local records of the current map to fill the list.
