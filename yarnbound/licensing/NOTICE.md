# Yarnbound credits

The game uses original art, layouts and synthesized music. See
[the register](licenses.json) for provenance. No Flutter assets, external
level layouts or ported physics are included. The bridge is the same
workspace code used by the hall.

The standalone build checks browser imports against the register and emits
`NOTICE.txt` alongside the game. Keep it with every copy of the build. The
room development server also uses the MIT-licensed ws package. Its license
ships with the server dependency at `node_modules/ws/LICENSE`. The locked
development tree records versions and licenses for build and test tooling.

Baloo 2 and Nunito are local variable fonts under SIL OFL 1.1.
The build checks the locked packages and adds their license files to
`NOTICE.txt`. Circuit is drawn in code from the owner's character reference.
No character sheet is bundled.
