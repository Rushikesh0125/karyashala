# The Prompter

A scene partner for actors. Pick a role and the rest of the cast speaks with you. If you freeze, a voice from the wings whispers your line. Afterwards you watch your take back, and a friend or acting coach can tell you what they saw and show you how they'd play a line.

Built for the Sarvam AI Year-End Hackathon, for the "Learn a New Skill" track. **Work in progress.**

## Run it

You need Node 20.12 or newer and a [Sarvam API key](https://indus.sarvam.ai/key-management).

1. Copy `.env.example` to `.env` and put your key after `SARVAM_API_KEY=`.
2. Run `node server.mjs`.
3. Open http://localhost:8130, choose a role, and press **Start the scene**. Headphones work best.

No microphone? Press **Watch a demo**: a recorded voice plays the actor and forgets a line on purpose. Your key is still needed, because the demo's lines are really checked.

## What happens in a scene

1. The cast says its lines, recorded with Sarvam's Bulbul voices.
2. On your line, the app listens. When you go quiet, Sarvam's Saaras turns your speech into text and the app compares it with the script. Small paraphrases are fine.
3. Each line allows its own dramatic pause. Stay silent longer and you hear the first two words, then the whole line. After that, the other actor covers and the scene goes on.
4. Whispers are played to you but not added to the recording. Without headphones, your microphone may still pick them up.

## Friends and coaches

1. After a take, choose what you were going for on a few lines and make a private link.
2. Your friend or coach watches and guesses the feeling. They see your answer only after replying.
3. They can record themselves playing a line, with the line before it as their cue, and leave a note.
4. You see how many people saw what you meant, and can play your version and theirs one after the other. Then do another take.

This needs no accounts, so a teacher can coach students who are somewhere else.

The app checks words, not feelings. People judge those. Sarvam's speech recognition returns text, so nothing here claims to know whether you sounded sad.

## Privacy

- A recording stays in the browser and is gone when you close the page, unless you save or share it.
- The sound of your own lines is sent, through this server, to Sarvam to check the words. Coaches' recordings are not sent to Sarvam.
- A shared take has a link that can't be guessed, but anyone who has the link can watch it. Only the browser that shared it can read replies or delete it.
- Shared takes and replies are deleted after 7 days. When you run the app yourself they are kept in the `takes/` folder, which Git ignores.

## Files

| Path | What it does |
|---|---|
| `web/scene.json` | The scene "The Key": lines, meaning, feeling, allowed pause, cover lines |
| `web/match.js` | Compares what you said with the line |
| `web/cue.js` | Decides when to whisper and when the cast covers |
| `web/rehearsal.js` | Runs a take: sound, listening, recording |
| `web/watch.js` | The friend's or coach's page: guess, demonstrate, advise |
| `web/feedback.js` | The actor's private feedback page |
| `api/handler.js`, `server.mjs` | Keeps the key private and talks to Sarvam |
| `api/takes.js`, `api/disk-store.js` | Private links, replies and automatic deletion |
| `voices.py` | Records the cast and whispers (Python and ffmpeg) |

Run the checks with `npm test`.

## Not built yet

A hosted version (links open only on your own computer until then), classes for academies, delivery notes, and more scenes and languages. The Hindi script has not yet been read by a fluent speaker outside the project.
