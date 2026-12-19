# dina-passinho-3d

Dina Passinho 3D — a 3D velociraptor character dancing passinho (Rio funk dance) at a night baile funk on a favela quadra (neighborhood court).

## View the site

Open https://dinasilvasauro.github.io/dina-passinho-3d/ — or serve this folder with any static server and open `index.html`.

## The model

The viewer loads the character from a single replaceable file, `assets/dina.glb`. The file currently in the repo is a temporary placeholder robot sample. To use the final Dina model, replace `assets/dina.glb` with the final file — no code changes are needed. Export the final model without Draco, Meshopt or KTX2 compression, because the viewer does not include those decoders.

## The scene

`baile.js` builds the whole set from code: the court, the paredão (speaker wall), the DJ booth, the houses, the street lamps and the crowd. `app.js` handles the model, the camera and the buttons.

## Controls

Drag to rotate, pinch or scroll to zoom. Use the clip buttons to switch dance moves, and the Play/Pause button to start or stop the dance.
