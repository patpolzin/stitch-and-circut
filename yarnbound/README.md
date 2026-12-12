# Stitch & Circuit · Yarnbound

A self-contained TypeScript platformer for touch, keys and controllers.
Run from this directory with Node 24. The browser game and the older
Flutter prototype in ../game have separate code and save data.

```sh
npm ci
npm test
npm run dev
```

Visit http://127.0.0.1:4318 for local duets. For the offline-capable solo
build, serve dist/ separately over HTTPS or localhost. The dev room server
is intended for loopback or a trusted private LAN. No account or paid
service is needed.

The game comes from cutstone-arcade at ccdb05c. This directory owns future
game development. Arcade integration uses the included cabinet bridge.
