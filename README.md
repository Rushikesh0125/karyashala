# Karyashala

Karyashala (कार्यशाला) means workshop.

**Try it: https://karyashala.jadhav-rushikesh-ggl.workers.dev** (pick a sample scene and press **Watch a demo** if you have no microphone)

Karyashala helps actors work in more than one language. Upload a script in any of ten Indian languages or English and rehearse it with an AI cast, even if you can't read the script: every word shows how to say it and every line says what it means. The other characters speak their lines and wait for yours. If you freeze, a voice from the wings whispers your line. Afterwards you watch your take back, and a friend or acting coach can tell you what they saw and show you how they'd play a line.

Built for the Sarvam AI Year-End Hackathon, for the "Learn a New Skill" track.

## Sarvam products used

| Product | What it does here |
|---|---|
| Saaras (`saaras:v4`) | Checks the actor's spoken lines, and writes down uploaded scene recordings |
| Bulbul (`bulbul:v4-flash`) | Speaks the cast's lines, the whispers and single words |
| Document AI | Reads scripts from PDFs, Word files and photos |
| Token Factory (`deepseekv4.1-flash-1214`) | Finds the roles, lines, meanings and feelings, and spells out how each word sounds |

## Run it

You need Node 20.12 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management).

1. Copy `.env.example` to `.env` and put your key after `SARVAM_API_KEY=`.
2. On Windows, double-click `start.cmd`. Anywhere else, run `node server.mjs` and open http://localhost:8130. Keep that window open while you act.
3. Upload your scene or pick a sample, choose a role, and press **Start the scene**. Headphones work best.

No microphone? Press **Watch a demo**: a recorded voice plays the actor and forgets a line on purpose. Your key is still needed, because the demo's lines are really checked.

## Put it online

The app also runs on Cloudflare's free plan. You need a Cloudflare account and [Wrangler](https://developers.cloudflare.com/workers/wrangler/) 4.45 or newer.

1. Run `wrangler deploy`. It creates the storage for shared takes.
2. Run `wrangler secret put SARVAM_API_KEY` and paste your key. It is kept as a secret and never appears in the code or the pages.

Anyone with the address can then use your Sarvam credit, so the hosted copy has limits. All visitors together can use ₹100 a day, which you can change with `DAILY_RUPEES` in `wrangler.jsonc`, and one visitor can use ₹30. When a limit is reached the sample scenes still work, but spoken lines are no longer checked. The amounts are worked out from Sarvam's December 2026 prices and rounded up, so check them if prices change.

## Bring your own scene

1. Upload a script as a PDF, Word file, text file or photo of the page, or paste it. Or upload a video or sound recording of the scene.
2. Sarvam's Document AI reads the pages. For a recording, Saaras writes down the words and separates the speakers.
3. If there are several scenes, you choose one.
4. A language model on Sarvam's platform works out the roles, what each person wants, every line, its meaning and its likely feeling. It also reads scripts written in Roman letters, such as Hindi typed in English.
5. The app then compares that reading with your script. Lines whose words don't match are marked, and spoken lines that were left out are listed, so you don't learn the wrong words. For a recording there is no script to compare with, so check it yourself.
6. You correct anything, choose the voices, and rehearse. Bulbul speaks the other parts, in any size of cast.

Scripts and voices work in Hindi, Tamil, Telugu, Bengali, Marathi, Kannada, Malayalam, Gujarati, Punjabi, Odia and English. Limits: 20 pages for each file, 10 minutes for each recording, and about 16,000 characters for each scene. A shared take can be up to 24 MB, about three minutes of video.

The model is `deepseekv4.1-flash-1214`. In a small test, `sarvam-105b` left out spoken lines.

## Say it without reading the script

Every word of dialogue has its sound right below it in English letters, so you can act in Tamil without reading Tamil: வடை is shown with *vadai* under it. This works for all ten Indian languages, in the script, on stage, in the whispers and on the page your friend or coach sees.

Tap any word in the script to hear it, a little slowly, in that character's voice. With a keyboard, Tab moves between lines and the arrow keys between words. A word is asked for once and then kept in your browser.

For uploaded scenes a language model spells the words the way people say them. `web/say.js` checks each one against its own letter-by-letter spelling and uses that instead when the two disagree. Sarvam's transliteration API was tried first, but it swapped some words for ones from other languages.

## The sample scenes

| Scene | Language | Kind |
|---|---|---|
| चाबी, The Key | Hindi | Family drama |
| கடைசி வடை, The Last Vada | Tamil | Comedy |
| తలుపు తీయకు, Don't Open the Door | Telugu | Thriller |
| শেষ ট্রাম, The Last Tram | Bengali | Romance |
| तिकीट, The Ticket | Marathi | Slice of life |
| ಬಾಡಿಗೆ ಮನೆ, House for Rent | Kannada | Ghost comedy |
| Notice Period | English | Office comedy |

These are original short scenes, not translations of one script. They were written with AI, and fluent speakers have not reviewed them yet.

To add one, put a file in `web/scenes/`, list it in `web/scenes/index.json`, and run `python voices.py <id>` to record its cast. Its poster comes from `posters/`.

## What happens in a scene

1. The cast says its lines, recorded with Sarvam's Bulbul voices. They speak plainly on purpose: the acting is your job.
2. On your line, the app listens. When you go quiet, Sarvam's Saaras turns your speech into text and the app compares it with the script. Small paraphrases are fine.
3. Each line allows its own dramatic pause. Stay silent longer and you hear the first word or two, then the whole line. After that the scene goes on. In the sample scenes the other actor covers for you; in your own script nobody invents words.
4. Whispers are played to you but not added to the recording. Without headphones, your microphone may still pick them up.
5. On stage the whole script stays in view and follows the scene. Press Space or **Line, please** to be whispered your line at once, hide your own lines to test your memory, pause without leaving a gap in the recording, or start over.

## Friends and coaches

1. After a take, choose what you were going for on a few lines and make a private link.
2. Your friend or coach watches and guesses the feeling. They see your answer only after replying.
3. They can record themselves playing a line, with the line before it as their cue, and leave a note.
4. You see how many people saw what you meant, and can play your version and theirs one after the other. Then do another take.

This needs no accounts, so a teacher can coach students who are somewhere else.

The app checks words, not feelings. People judge those. Sarvam's speech recognition returns text, so nothing here claims to know whether you sounded sad.

## Privacy

- A script or recording you upload is sent, through this server, to Sarvam to be read. Sarvam's documentation gives 8 days as the time it keeps files sent to Document AI.
- If you upload a script and a recording together, only the script is sent.
- Your scenes and their voices are stored in your browser, not on this server. Sharing a take also shares that scene's lines with whoever has the link.
- A recording stays in the browser and is gone when you close the page, unless you save or share it.
- The sound of your own lines is sent, through this server, to Sarvam to check the words. Coaches' recordings are not sent to Sarvam.
- A shared take has a link that can't be guessed, but anyone who has the link can watch it. Only the browser that shared it can read replies or delete it.
- Shared takes and replies are deleted after 7 days. When you run the app yourself they are kept in the `takes/` folder, which Git ignores. The hosted copy keeps them on Cloudflare.
- To limit how much one visitor can use, the hosted copy keeps a scrambled form of their internet address until the next day's first visitor. This app writes no addresses to logs.

## Files

| Path | What it does |
|---|---|
| `web/scenes/` | The scripts: lines, meaning, feeling, allowed pause, cover lines, voices |
| `web/new.js`, `web/build.js` | Uploading, and checking the AI's reading against the script |
| `web/clips.js`, `web/voices.js` | Casting, speaking and whispering lines for uploaded scenes |
| `web/say.js` | How each word sounds, in English letters |
| `web/hear.js` | Plays a word when you tap it |
| `web/mine.js` | Keeps your scenes in this browser |
| `api/scripts.js` | Reads files, understands scenes and speaks lines, through Sarvam |
| `web/match.js` | Compares what you said with the line |
| `web/cue.js` | Decides when to whisper and when the cast covers |
| `web/mode.js` | Dark and light modes. Both sets of colours are at the top of `web/style.css` |
| `web/rehearsal.js` | Runs a take: sound, listening, recording |
| `web/watch.js` | The friend's or coach's page: guess, demonstrate, advise |
| `web/feedback.js` | The actor's private feedback page |
| `api/handler.js`, `server.mjs` | Keeps the key private and talks to Sarvam |
| `api/takes.js`, `api/disk-store.js` | Private links, replies and automatic deletion |
| `worker.js`, `api/kv-store.js`, `wrangler.jsonc` | The hosted copy, on Cloudflare |
| `api/meter.js` | Daily limits for the hosted copy |
| `posters/` | Renders the scene images: seven small 3D sets lit with a light tracer |
| `voices.py` | Records the cast and whispers (Python and ffmpeg) |

Run the checks with `npm test`.

## Not built yet

Classes for academies, and delivery notes.
