# Bring your own model

fretRoad has **no AI model, no AI account and no server**. The AI coach and the riff helper only give you a plug: you connect
a model you already have, and whether the answers are any good depends on that model.

## The AI coach

Press **AI coach** in the header (or **Start a coach session** on Songs, or **Coach me on this song** in play-along).

- **Chat** with a coach that acts as an expert guitar teacher: plans for someone who has never held a guitar, soloing plans,
  rhythm, theory, specific songs. Most of its questions come with answer buttons you can tap, plus **Other...** to type your own.
- **Practice setup and tempo ladder**: song, chords, time signature, capo, take length, click. Songs faster than 70 bpm start at
  60 and step up after each clean take. The coach can suggest a setup you apply with one tap.
- **Recorded takes** (30 s to 2 min): fretRoad finds every strum and measures it against the click, in your browser: steadiness,
  rushing or dragging, drift, late chord changes, missed beats, and a chord check. Press **Calibrate** once so "ahead or behind"
  is exact. The timing report works without a model; with one, the coach explains it and tells you what to practise.
- **Memory**: the coach keeps short notes about you (level, guitar, goals, what you are working on, what keeps going wrong) and a
  log of your takes. They are saved in your progress on this device, per player, and sent with each message so it does not ask
  the same things again. See and delete them under **What your coach remembers**. **New session** clears the chat, not the notes.
- **This week**: ask for a 7-day plan. Each day starts with the Daily warm-up and ticks itself off when you do the warm-up or
  record a take that day (or tick it by hand). **Adjust to my takes** asks the coach to rework the rest of the week, and it may
  do so on its own after a take report.
- **Song charts**: type a song name under Practice setup and the coach drafts the chords by section, capo, tempo and strum. Check
  it, then **Save to my Songs** (for the play-along), **Practise it here**, or **Edit before saving**. Chords only, never lyrics.
- **Weekly recap**: worked out on your device from the take log (steadiness, offset, each chord change, best clean tempo), this
  week against last week. **Ask the coach about my week** sends those numbers as text.
- **Read replies aloud** uses your browser's own speech; nothing extra goes to the model. It stops when you record a take.
- **Outside the coach screen**: **Ask the coach** on a lesson step, **Ask the coach why** after a quiz answer, and a five-minute
  drill built from the questions you missed, on the quiz result. Each is one message.
- **Daily tip**: once you have talked to the coach, the map shows one short tip a day, which costs one small message a day. Hide
  it from the tip itself, or with **Daily tip on the map** on the coach screen.

The coach's instructions are in [`js/coach/coach-prompt.js`](../js/coach/coach-prompt.js) and go with every message.

## What it costs

fretRoad is free; you pay your provider for the tokens your model uses. Each coach message sends about 4,800 tokens of
instructions and screen state, plus recent chat (about 1,500) or a take report (about 400). Replies are about 800 tokens
(1,200 for a take review) including the model's thinking. With an Anthropic key, roughly what $5 buys (prices as of
December 2026):

| Model | Price per million tokens (in / out) | Coach messages | Take reviews |
|---|---|---|---|
| Sonnet 5.5 (the default) | $2 / $10 | about 400 | about 300 |
| Opus 5.5 | $4 / $20 | about 200 | about 150 |
| Haiku 5.5 | $0.10 / $0.50 | several thousand | several thousand |

A 20-minute session (10 messages, 3 takes) is about 15 cents with Sonnet. The Anthropic provider uses prompt caching, so the
standing instructions and the chat so far are read back at a tenth of the input price on the next message within a few minutes.
A model on your own computer costs nothing. The same table is under **What it costs** in **AI settings**.

## What the riff helper does without any AI

On a song with a recording, open **Riff helper**, mark a short single-note bit with **Start here** / **End here**, and press
**Read the notes**. fretRoad listens in your browser, lists the notes, and suggests strings and frets as a tab. This is a
first guess and works best on one note at a time (not chords or busy mixes).

## What is sent when you ask your model

Only text. For the coach: its instructions, your chat, its notes about you, the practice setup, and take reports (timing numbers).
For the riff helper: the notes (name, time or beat, length), the suggested tab, tuning, capo, tempo, and the chord under the riff.
**The audio never leaves your device.** The request goes straight from your browser to the address you set. Your key is
kept only in your browser's local storage on this device and is not part of your saved progress or backups.
Use **Forget my settings** to remove it.

## Several players on one device

The first player on a device is always the main player and cannot be removed. Every other player has their own AI settings and
key. A new player is asked how their coach should work: **Connect my own**, **Ask to use** the main player's model, or **Not now**.

- A request waits on this device. The main player sees it as a pop-up the next time they play, and can also answer it under
  **AI settings**. Nothing is shared before they press **Approve**, and **Stop sharing** ends it at any time.
- With a shared model, the other player's questions go to the main player's provider and are paid from that account. The
  game does not show them the key. Chats, notes and plans stay separate, and so do backups.
- There are no accounts or passwords: anyone holding the device can switch to any player, and someone who opens the browser's
  developer tools can read what is stored there. Share a device only with people you trust with the key.

## Providers built in

| Provider | Use it for | Needs |
|---|---|---|
| OpenAI-compatible | OpenAI, Ollama, LM Studio, OpenRouter, vLLM and most others | address, model name, key (optional for local) |
| Anthropic Messages API | Claude models | address, API key; model optional |
| My own server (simple JSON) | anything you wrap yourself | an address that accepts the request below |

Model names: for Anthropic, leave it empty for the newest Sonnet, or write it loosely ("Opus", "sonnet 5.5", "Claude Haiku");
it is turned into the exact id. For OpenAI-compatible servers, an empty model name means the first model the server lists.

Plain `http://` is only accepted for `localhost` and your own network, so a key is never sent in the clear over the internet.

### Local models and CORS

Browsers only let a page call a server that allows it. For Ollama, start it with your page's origin allowed, for example
`OLLAMA_ORIGINS=https://tanmayhc7.github.io ollama serve`. The phone apps have addresses of their own, so for those use
`OLLAMA_ORIGINS="https://tanmayhc7.github.io,fretroad://*,https://appassets.androidplatform.net" ollama serve`. LM Studio has a "Enable CORS" switch.

## Your own server (simple JSON)

fretRoad sends `POST` with `Content-Type: application/json`:

```json
{ "task": "riff", "system": "...instructions...", "user": "...notes and tab as text...",
  "data": { "notes": [], "positions": [], "tab": "", "capo": 0, "bpm": 96, "chord": "Am", "tuning": [40,45,50,55,59,64] } }
```

and expects either `{ "text": "the answer" }` or a JSON string. Answers are shown as plain text, never as HTML.

The coach sends `"task": "coach"` and adds `"messages"`, the conversation so far
(`[{ "role": "user" | "assistant", "content": "..." }]`, ending with the newest message); `user` is that newest message.

## Writing a provider (a few lines of JavaScript)

Add a file, load it after `js/ai/ai.js`, and register it:

```js
FretRoadAI.register({
  id: 'mine',                      // a-z, 0-9 and -
  name: 'My model',
  fields: [ { key: 'url', label: 'Address' }, { key: 'key', label: 'Key', secret: true, optional: true } ],
  ask: function (req, cfg) {       // req = { task, system, user, messages, data }, cfg = the saved field values
    return fetch(cfg.url, { method: 'POST', body: JSON.stringify(req) })
      .then(function (r) { return r.json(); }).then(function (j) { return j.text; });
  }
});
```

`ask` returns a promise of a string. The provider then shows up under **AI settings**.
