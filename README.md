# SENSEI

**Shushi** is a 3D desktop companion for Windows. She lives on your taskbar, sits on your app windows, chats in Hinglish, keeps you focused and reacts to your facial expression through the webcam.

![Shushi's gestures: wave, heart, dance, blush, nyan and peace](docs/shushi.png)

Built with Electron, TypeScript, Three.js, three-vrm, the Gemini API and a Python (OpenCV) sidecar.

## Features
- **Desktop avatar:** transparent always-on-top window, clicks pass through empty space, walking, blinking, cursor watching, drag and throw with gravity, headpats and pokes
- **Sits on windows:** drop her on the top edge of an app window or on the taskbar; she follows the window when you move it
- **Chat and voice:** Gemini text chat, microphone input, spoken replies with lip-sync
- **Productivity:** focus timer, goals, encrypted memory (timer, goals and memory commands work offline)
- **Mood detection:** on-device expression recognition; Shushi reacts, and gives a mood report after a focus session
- **PC actions:** opens apps and sites from a fixed allowlist, looks at your screen when you ask

## Run (Windows, Node.js 22+)

    npm install
    npm run dev

To quit: right-click the pink tray icon > `Band karo`.

## Chat
Double-click Shushi (or tray > `Chat kholo`). The first time, paste a free key from https://aistudio.google.com/apikey inside the app. Press 🎤, speak, press again.

The key is stored with Windows encryption. Messages go to Google Gemini, along with your saved facts and goals. Microphone audio is also sent to Gemini to be turned into text. To change the model, set `geminiModel` in `%APPDATA%/sensei/settings.json`.

## Commands (work offline)
| Say or type | What it does |
|---|---|
| `40 minute focus` / `focus band` / `kitna time bacha` | focus timer |
| `focus report` / `mood report` | mood percentages for the focus session |
| `goal add graphs revise` / `mere goals` / `1 ho gaya` | goals |
| `yaad rakho mera exam Monday ko hai` / `kya yaad hai` / `sab bhool jao` | memory |
| `walk karo` / `ruk jao` | walk, stop |
| `dance karo`, `wave karo`, `taali bajao`, `jump karo`, `namaste`, `so jao` | gestures |
| `baitho`, `neeche baitho`, `side mein baitho`, `let jao`, `utho` | sit, lie down, get up |
| `peace`, `nyan`, `dil banao`, `gol ghumo`, `chhup jao`, `wink karo`, `sharmao`, `flying kiss` | cute reactions |

She also does things on her own: swings her legs on the taskbar, dances, and falls asleep after 3 minutes without mouse movement. Tray > `Chup raho` silences her dialogues.

## PC actions
- `VS Code kholo`, `open YouTube`, `Downloads kholo`: only the fixed list in `src/shared/actions.ts`
- `screen dekho, ye error kya hai`: one screenshot of the whole screen is sent to Gemini. It is not saved to disk, but private content is **not** masked, so close it first.

## Voice
Tray > `Awaaz`. The default is Gemini TTS (`Leda`); Windows speech is the fallback. With the Gemini voice, every reply (including ones from saved memory) is sent to Google. Change the speaking style with `voiceStyle` in `settings.json`.

## Mood detection (camera)
One-time setup (Python 3.10+):

    pip install -r emotion/requirements.txt

Then tray > `Camera se mood pehchano`, or type `camera on`. Use `camera band` to stop and `mera mood kya hai` to ask.

During a focus session Shushi counts the moods she sees, and reports percentages at the end. Only the percentages are saved.

- The camera is **off** every time the app starts.
- No photo or video is saved or sent off your PC; recognition runs locally.
- The line Shushi speaks may go to Gemini TTS (it can hint at your mood). Choose the Windows voice to avoid that. The report's numbers are not sent to TTS.
- It reads expressions, not feelings, and can be wrong in low light or at an angle.

The models are pretrained, from [OpenCV Zoo](https://github.com/opencv/opencv_zoo): YuNet face detector (MIT) and MobileFaceNet expression model (Apache 2.0).

## Mirror mode (she copies you)
Type `mirror mode` (or `meri copy karo`, or tray > `Mirror mode`). It turns the camera on. Sit so your face and hands are both in frame.

- Raise or wave your hand: she copies it with the matching hand, like a mirror, finger by finger
- Tilt your head or lean: she does too; smile, frown or look surprised and her face follows
- Make a heart with both hands, a finger heart, a thumbs up, a peace sign or wave: she reacts

`mirror off` stops copying (`camera off` stops the camera). Hand points are computed on your PC and are not saved or sent. Hand tracking uses more CPU while the mode is on. It works from 2D points, so hands pointing towards the camera or touching each other can be read wrong.

Hand models and wrapper code (`emotion/zoo/`) are from [OpenCV Zoo](https://github.com/opencv/opencv_zoo): MediaPipe palm detection and hand pose (Apache 2.0).

## Sitting on windows
Pick her up and drop her waist near the top edge of an app window or the taskbar. Anywhere else, she falls. If the window is closed, minimised, maximised or covered, she gets down. The app reads only window positions and sizes, never their contents. The idea comes from [Mate-Engine](https://github.com/shinyflvre/Mate-Engine); the code is our own.

## Animations
Drop a `.vrma` file named after a gesture into `assets/animations/` (details in the README there).

Optional sleep animation: `npm run import-sleep` downloads [Mate-Engine](https://github.com/shinyflvre/Mate-Engine)'s animation (© Shiny) and converts it for your model. It remains theirs: non-commercial use only, with attribution, no separate redistribution. That is why the file is in `.gitignore`.

## Your own model
Make one in VRoid Studio (free), export VRM and save it as `assets/models/shushi.vrm` (or tray > `Model badlo`).

The bundled `placeholder.vrm` is pixiv Inc.'s VRM1_Constraint_Twist_Sample (from pixiv/three-vrm, VRM Public License 1.0).

## Roadmap
- [x] Desktop avatar, gestures, sitting on windows
- [x] Gemini chat, voice and lip-sync
- [x] Focus timer, goals, encrypted memory
- [x] Opening apps, seeing the screen
- [x] Camera mood detection and focus report
- [ ] Teaching board, browser agent

## Test
    npm test
    npm run typecheck

## Credit
Inspired by NAMAN-VERMA-02/manyaki-companion. The code was written separately.
