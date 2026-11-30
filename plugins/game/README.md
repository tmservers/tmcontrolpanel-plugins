# Game

Gives panel admins an in-game **Game** window with the panel's game page: the map rotation, jump and next map, skip and restart, the mode script and its settings.

## In game

Admins open the window with the 🎮 button in the action group (shown to admins only) or with `/game`. Players who are not admins get nothing, and every action re-checks admin rights on the server.

The window has two tabs:

- **Map rotation** lists the maps, ten per page, and marks the current and next map. **Jump** switches to a map right away and **Next** queues it. **Remove** takes a map out of the rotation after a second click on **Confirm**; the current map can't be removed. **Skip** goes to the next map and **Restart** restarts the current one. A mode script select with **Set** changes the server's script for the next map.
- **Add maps** (only on servers with a file manager) lists the map files on the server, with a filter. **Add** puts a map at the end of the rotation and **Play next** right after the current map. Maps already in the rotation are marked.
- **Script settings** lists the settings of the current mode script, eight per page. Edits, including boolean toggles, stay in a draft and survive paging and tab switches. **Save** sends only the changed settings, converted to the setting's type, and rejects invalid values such as `1.5` for a whole number. **Discard** drops the draft.

A script change applies with the next map, not immediately. The window says so after you apply it.

## Panel only

The script select lists the built-in Nadeo scripts and, when the server has a file manager, the server's own scripts. Without a file manager only the built-in scripts are listed; pick **Custom script…** to type any other path. Loading and saving match settings files and playlists stay in the panel.

## Capabilities

- `ui` displays the window and the action group button.
- `maps:read` reads the map list and the current and next map.
- `maps:write` jumps to a map, sets the next map, and adds and removes maps. Skip and restart use it too.
- `mode:control` changes the mode script and reads and saves its settings.
- `files:read` lists the server's scripts and map files through its file manager. The plugin only sees file paths, never file contents or the file manager's address and password.

This plugin requires a TMControlPanel panel with plugin SDK 6 support.
