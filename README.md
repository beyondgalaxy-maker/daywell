# Daywell

A quiet task list that sorts your day. Type what you need to do; Daywell (and Claude, if you add a key) figures out when it should happen, how long it takes, and what deserves your attention today.

**Open it:** https://beyondgalaxy-maker.github.io/daywell/

It's a static site with no server and no account. Tasks live in your browser. Optional Google sync keeps your phone and laptop in step.

## Using it

- **Today** (left) is what you're doing today, in order. **Everything else** (right) holds upcoming, undated, once-a-week, and repeating tasks.
- **Enter** adds a task. Daywell reads details at the end of what you type:

  | You type | It understands |
  | --- | --- |
  | `call mom tomorrow 3pm 15m` | date, time, takes 15 minutes |
  | `essay due friday p2` | deadline Friday, priority 2 (High) |
  | `renew passport p0` | priority 0 (Top): your top priority |
  | `piano every day 30-60m` | repeats daily, takes 30–60 minutes |
  | `laundry every sunday` / `gym mon, wed and fri` | fixed weekdays |
  | `call grandma weekly` | once a week, any day |
  | `cut nails every 2 weeks` | 14 days after you last did it |
  | `pay rent every 1st` | monthly |
  | `#school`, `optional` | area, nice-to-have |

  Paste several lines and Enter adds one task per line.
- **Enter** always adds what you typed, as is. **Ctrl/⌘ + Enter** (or the green ✦ button next to +, handy on a phone) sends it to Claude instead. It splits brain dumps into tasks, estimates times for clear ones ("cut nails" is 10 minutes), asks quick tap-to-answer questions about unclear ones, and can edit, complete, or delete tasks when you ask ("move laundry to Saturday", "I finished piano"). You can also ask questions ("I have 30 minutes, what should I do?"). Every change is one Undo.
- **Plan my day** (automatic each morning if you like) has Claude look at your calendar events and their lengths, the free time you have each day this week, how long each task takes (and how long it really took before), deadlines, how long things have waited and how often they've been pushed back. It marks 1–3 **Focus** tasks, orders the day (deep work early, quick tasks in short gaps), pulls in what matters, moves low-value work off an overloaded day, schedules big or neglected tasks onto days with room, re-ranks your Anytime list, and writes a short brief. It never changes your priorities or deadlines.
- **Priorities** run from P0 (Top) to P4 (Low). A **P0** is a big card at the top of Today, above everything else, and it always goes on today. Urgent and high ones (P1, P2) go on today by themselves when they fit: the free time left around your events, at most three a day and five to-dos in all. Each says "Added: it fits today". This happens each morning and whenever you add a task or make one more important. Turn it off in Settings → Your day.
- **History → What changed** lists every change to your tasks from any device: when, who (you, Claude or Daywell), on which device, and what it was before ("Priority P0 → P3", "Day today → Wed"). A priority going down, a deletion, or something leaving today shows in red. **Put back** undoes that one change. Each task's details have its own History too.
- **Syncing keeps every device's changes.** Each part of a task (name, priority, day, estimate…) remembers when it last changed, so a phone or laptop with an old copy can't undo what you did elsewhere. Daywell's own changes (the morning pass, the automatic plan) only run right after a sync that worked, and the automatic morning plan never moves tasks to other days: only a plan you ask for does.
- **Not today** takes a to-do off today in one click (the arrow on the row, or swipe left on a phone), or two (⋯ → Not today). It goes back to Everything else and stays off today, even if it's due, and nothing puts it back until tomorrow. Take the same one off twice in a week and Daywell stops adding it by itself for a while. A P0 comes back the next day.
- **Worth doing today** suggests tasks that are due soon, waiting a long time, or overdue repeats, even without Claude.
- Drag tasks to reorder Today or pull them in from Everything else. Alt + ↑/↓ reorders with the keyboard.
- The bar under the date is your day: events, what's already passed, and how your task time fits into the free time left.
- **Calendar** shows any month and any day's plan, history, and events. **History** shows streaks, a six-month heatmap, everything you finished, and recently deleted tasks.
- Start a timer on any task; Daywell remembers how long things really took and Claude uses that to correct its estimates.
- **Birthdays**: the day before someone's birthday, "Wish them a happy birthday" shows up in Today. Daywell reads them from your Google calendar however they're written, and you can import the ones saved in your phone's contacts (Settings → Birthdays → Import, with a .vcf export; only names and birthdays are kept) or just tell Claude.
- **Partly done** (in a task's ⋯ menu, its details, or the timer bar) logs progress without checking it off. A one-off stays on your list and comes back as "Partly done yesterday"; a routine gets a half square in its history that keeps the streak without adding to it. Tell Claude "did half of the bio review" and it does the same, noting what's left.

## Connect Claude

Settings → Claude → paste your Anthropic API key. Defaults: model `claude-sonnet-5-5`, effort Medium. The key is stored only in your browser and sent only to `api.anthropic.com`. Medium effort can take 10–30 seconds for long lists; Low answers in about 5.

## Google Calendar and sync (optional, free)

Daywell talks to a small Google Apps Script that runs in your own Google account. It reads your calendars and stores a compressed copy of your tasks so all your devices stay in sync.

1. Settings → Google Calendar and sync → **Copy script**. It holds no keys: the first Daywell that connects registers its own private key with it.
2. Go to [script.google.com](https://script.google.com/home/projects/create), replace the sample code, and Save.
3. **Deploy → New deployment → Web app**. Set *Execute as: Me* and *Who has access: Anyone*, then Deploy.
4. Allow access. If Google says the app isn't verified, choose *Advanced → Go to … (unsafe)*. It's your own script.
5. Paste the Web app URL (ends in `/exec`) into Daywell and press **Connect**.

On your other devices, use **Copy setup link** in Settings and open it there.

The script source is in [`apps-script/Code.gs`](apps-script/Code.gs).

## Privacy

- No Daywell server exists. The site is static files on GitHub Pages.
- Tasks are stored in your browser's local storage and, if you connect Google, in your own Apps Script's storage.
- Your Claude key never leaves your device except in requests to Anthropic. Setup links contain your keys, so only send them to yourself.
- Settings → Your data lets you download a backup or restore one.

## Development

Plain HTML, CSS, and JavaScript modules. No build step.

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node --test tests/*.test.mjs  # engine tests
```

| File | What it does |
| --- | --- |
| `js/engine.js` | Dates, repeats, what shows on which day, scoring, quick-add parsing, sync merge |
| `js/store.js` | Saved state, item-level undo/redo, task changes |
| `js/ai.js` | Claude prompts, structured-output schemas, API calls |
| `js/google.js` | Apps Script client, calendar events, sync |
| `js/app.js` | Interface and interactions |
| `apps-script/Code.gs` | The Google side of calendar + sync |
| `sw.js` | Offline support |
