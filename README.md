# dina-passinho-3d

Dina Passinho 3D — a 3D velociraptor character dancing passinho (Rio funk dance) at a night baile funk on a favela quadra (neighborhood court).

## View the site

Open https://dinasilvasauro.github.io/dina-passinho-3d/ — or serve this folder with any static server and open `index.html`.

## How to play

Tap to start. Arrows climb to the hit zone at the top of the screen: press the matching arrow (touch buttons or keyboard arrow keys) as each one lands. 16 hits in a row start FEVER TIME, with double points for 8 seconds. A Miss makes Dina stumble and ends the combo. Scores are saved on your device only.

## The code

- `chart.js`: song tempo (150 BPM) and the arrow chart.
- `game.js`: song clock, judging, score, fever, arrow HUD, results and saved scores.
- `dancer.js`: the model, her dance cycle and the stumble.
- `camera.js`: the automatic camera.
- `baile.js`: the whole set, built from code: court, paredão (speaker wall), DJ booth, houses, street lamps and crowd.
- `app.js`: connects everything and runs the render loop.

## The model

Dina is a single file, `assets/dina.glb`. A replacement needs the clip names listed in `dancer.js`. Export it without Draco, Meshopt or KTX2 compression, because the game does not include those decoders.
