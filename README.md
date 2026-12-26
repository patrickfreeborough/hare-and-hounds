# Hare and Hounds

UK pool for friends. One small Node server hands out the game, connects players and keeps the league.

## Put it on Render

1. Make a **private** repository on github.com, then use **Add file > Upload files** and drop in every file from this folder (the files themselves, not the folder).
2. On render.com, choose **New > Blueprint**, connect GitHub and pick the repository. Render reads `render.yaml`.
3. Fill in the value it asks for:
   - `OWNER_PIN`: your own PIN for starting a new league season. Pick something hard to guess.
4. Approve it. When the service says **Live**, open its address.
5. On your own phone, open the address once with `?owner=YOUR_PIN` on the end. That phone can then reset the league.

## Updating

Upload the changed files to the same repository. Render rebuilds by itself.

## The league

Free Render servers forget everything when they sleep. Phones keep a copy of the league and hand it back when they next connect, so results survive as long as one player who has them comes back. For permanent storage, make a Postgres database and add its connection string to the service as `DATABASE_URL`. No code change is needed.

## Run it on a computer

`npm install`, then `npm start`, then open http://localhost:3000

## Sounds

`music.mp3` is an original tune made for this game. `banter.mp3` holds the crowd noises and comments. The voices are computer generated with Piper, using the en_GB VCTK voice (CC BY 4.0, University of Edinburgh) and the en_GB northern_english_male voice (OpenSLR 83, CC BY-SA 4.0). The file is shared under CC BY-SA 4.0.
