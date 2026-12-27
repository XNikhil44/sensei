# SENSEI

Shushi: ek 3D desktop companion jo Windows taskbar par chalti hai.

## Chalao (Windows, Node.js 22+)

    npm install
    npm run dev

Band karne ke liye: system tray mein pink icon par right-click > Band karo.

## Abhi kya hota hai (Phase 1)
- Transparent, always-on-top window; khali jagah ke click neeche wali app ko jaate hain
- Taskbar par idle aur walk, palkein jhapakna, cursor dekhna
- Drag karke uthao aur phenko: girti aur bounce karti hai
- Click: khush hokar haath hilati hai
- Tray: wapas lao, model badlo, band karo

## Chat
Shushi par double-click (ya tray > Chat kholo). Pehli baar free key daalo: https://aistudio.google.com/apikey
🎤 dabao, bolo, dobara dabao.
Key Windows encryption se save hoti hai. Messages Google Gemini ko jaate hain.
Model badalna ho to `%APPDATA%/sensei/settings.json` mein `geminiModel` likho.

## Commands (bina internet ke bhi)
| Bolo ya likho | Kaam |
|---|---|
| `40 minute focus` / `focus band` / `kitna time bacha` | focus timer |
| `goal add graphs revise` / `mere goals` / `1 ho gaya` | goals |
| `yaad rakho mera exam Monday ko hai` / `kya yaad hai` / `sab bhool jao` | memory |

Memory PC par encrypted rehti hai. Normal chat ke saath saved facts aur goals Gemini ko bheje jaate hain.
Mic ki awaaz bhi text banane ke liye Gemini ko jaati hai.

## PC actions
- `VS Code kholo`, `open YouTube`, `Downloads kholo`: sirf `src/shared/actions.ts` ki fixed list
- `screen dekho, ye error kya hai`: poori screen ka ek screenshot Gemini ko jaata hai. Disk par save
  nahi hota, lekin private cheezein chhupayi **nahi** jaati, isliye bolne se pehle unhe band karo.

## Walk
Chat mein `walk karo` ya `thoda chalo` likho. Beech mein rokne ke liye `ruk jao` ya `stop walking`.
Ye commands offline bhi chalti hain. Chalte waqt tap karne par Shushi ruk kar react karti hai.
Khud se walk karne se pehle wo gesture khatam hone aur cursor hatne ka wait karti hai.

## Gestures
`dance karo`, `wave karo`, `taali bajao`, `jump karo`, `stretch karo`, `namaste`, `so jao`.
Khud bhi: idle gestures, sochna, girne par land, 3 minute cursor na hile to so jaana.

## Chhoona aur uthana
- Pakad kar hilao: hip se uthti hai, gravity se jhoolti hai, gussa karti hai
- Sir par tap: headpat; body par tap: poke; baar baar tap: naraaz
- Zor se phenko: chakkar aate hain
- `peace`, `nyan`, `dil banao`, `gol ghumo`, `chhup jao`, `gussa karo`, `hasso`
- Tray > `Chup raho` se dialogues band. Dialogues ki awaaz pehli baar ke baad PC par cache rehti hai.

## Apni marzi ki harkatein
Kabhi taskbar par baithkar pair jhulati hai, zameen par baithti ya letti hai, dance aur ada dikhati hai.
3 minute mouse na hile to let kar so jaati hai. Commands: `baitho`, `neeche baitho`, `side mein baitho`,
`let jao`, `utho`, `jhuk kar dekho`, `jhaanko`, `wink karo`, `sharmao`, `flying kiss`, `jhoomo`, `idol dance`.

## Awaaz
Tray > Awaaz. Default Gemini TTS ki `Leda` voice (anime style). API key na ho ya TTS fail ho to
Windows ki awaaz. Gemini awaaz ke liye Shushi ka har jawab (saved memory wale bhi) Google ko jaata hai.
`settings.json` mein `voiceStyle` se bolne ka andaaz badal sakte ho.

## Mood pehchanna (camera)
Shushi tumhare chehre ka expression dekh kar react karti hai: khush, udaas, gussa, hairaan, ghabraaya, aur thodi der baad wapas aane par welcome.

Ek baar (Python 3.10+ chahiye):

    pip install -r emotion/requirements.txt

Phir tray > `Camera se mood pehchano`, ya chat mein `camera on`. `camera band` se band, `mera mood kya hai` se poochho.

- Camera har baar app khulne par **band** rehta hai.
- Video ya photo disk par save nahi hoti aur internet par nahi jaati; pehchaan PC par hoti hai.
- Shushi jo line bolti hai wo awaaz banane ke liye Gemini TTS ko ja sakti hai (line se mood ka andaaza lag sakta hai). Na chahiye to tray > Awaaz > Windows.
- Expression se andaaza hai, mann ki baat nahi. Kam roshni ya tedhe chehre par galat ho sakta hai.

Models [OpenCV Zoo](https://github.com/opencv/opencv_zoo) se: YuNet face detector (MIT) aur MobileFaceNet expression model (Apache 2.0).

## Baithana
Use pakad kar uthao aur kamar ko kisi app window ke upari kinare ya taskbar ke paas laakar chhodo, wahan baith jaayegi. Baaki jagah chhodne par neeche aa jaati hai. Window hilao to saath chalti hai; window band, minimize, maximize ya dhak jaaye to utar aati hai. Chat mein `utho` likhne par bhi utarti hai.

Iske liye app sirf khuli windows ki jagah aur size padhta hai (andar ka kuch nahi). Tareeke ka idea [Mate-Engine](https://github.com/shinyflvre/Mate-Engine) se liya hai; code apna hai.

## Ready-made animations
`assets/animations/` mein `.vrma` file daalo (naam gesture wala). Details wahan ke README mein.

## Sleep animation (Mate-Engine se)
`npm run import-sleep` chalao. Ye [Mate-Engine](https://github.com/shinyflvre/Mate-Engine) (© Shiny) ki sleep animation download karke apne model ke liye badal deta hai. Animation uski hai: sirf non-commercial use, naam ke saath, alag se baantna mana. Isliye file `.gitignore` mein hai.

## Apna model
VRoid Studio (free) mein banao, VRM export karo, aur `assets/models/shushi.vrm` naam se rakho
(ya tray > "Model badlo").

`placeholder.vrm` pixiv Inc. ka VRM1_Constraint_Twist_Sample hai (pixiv/three-vrm repo se,
VRM Public License 1.0).

## Roadmap
- [x] Phase 1: desktop avatar
- [x] Phase 2: Gemini text chat, bol kar jawab, lip-sync; mic se baat
- [x] Phase 3: focus timer, goals, encrypted memory
- [x] Phase 4a: apps kholna, screen dekhna
- [ ] Phase 4b: teaching board, browser agent

## Test
    npm test
    npm run typecheck

## Credit
Idea NAMAN-VERMA-02/manyaki-companion se inspired. Code alag se likha gaya hai.
