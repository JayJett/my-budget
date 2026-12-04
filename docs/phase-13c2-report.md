# Phase 13C.2: Format check before the Net Worth expansion

Every saved budget carries a format number (`version`, currently 4). Before this change, an older copy of the app that met a newer budget would "tidy it up" back to format 4 and save it. A stale tab did this as soon as a live update arrived. A queued offline edit did it on reconnect. Any field or account type it didn't recognise could be changed or lost.

Now an app never opens, converts or saves a budget in a newer format than it understands. It shows a friendly "Time to update" screen instead.

Production check (read-only, version numbers only): all 4 budgets are format 4, so nobody is locked out.

## How it works

**1. One rule in the model** (`js/model/schema.js`)
- `isNewerFormat(doc)` is true when the version is above the newest format this app knows, or when it can't be read (for example `"five"` or `4.5`). When unsure, the app leaves the budget alone.
- `migrate`, `fromStored` and `normalise` throw `NewerFormatError` instead of converting backwards, so every path into the app is covered.
- Budgets with no version (older budgets, and new empty households) still upgrade forwards as before.

**2. The sync store stops cleanly** (`js/sync/store.js`). It checks the format at every point where a budget arrives or a save leaves:

| When | What happens |
|---|---|
| Opening a budget (online, or from the copy on this device) | Refused. Nothing is converted, cached or saved. Pending edits on the device are left exactly as they were. |
| A live update arrives in a newer format | The store stops at once, even mid-save or during the 0.8 s save pause. The update is not queued, converted or shown. The unsent edit is kept on the device. |
| The reply to a save shows a newer format | It stops there. Nothing more is sent. |
| Before a save, after being offline or after live updates dropped | The store reads the budget first. This catches an upgrade that was missed while offline. |
| A payday change (Playbook commit) | Refused before anything is sent. |
| Importing a backup file from a newer app | Refused, with a message to update first. |
| Progress snapshots saved in a newer format | Left out, not misread. |

**3. A friendly screen** (`js/ui/auth.js`, `js/ui/app-update.js`)
- The screen says: "Time to update Moni Money. *Our budget* was saved by a newer version… Nothing has been lost."
- If there are unsent edits, it says they're kept on this device and weren't sent.
- **Update now** asks the browser for the new version, lets it take over (service worker), then reloads.
- If nothing newer is found, it reloads and says so honestly. It never pretends to have updated.
- The screen also offers to open your other households, or to sign out.
- Screenshots: `tests/browser/screenshots/p13c2-update-390-light.png`, `-390-dark.png`, `-320-light.png`.

**4. Unsaved edits remember their format**
- Edits kept on the device now record the format they were made in (`format`).
- After a future update, the app converts both sides of those edits to the new format and replays only the fields that changed.
- A whole-budget replacement, or an edit it can't convert, is never sent. It stays on the device and the person is told.

**5. Database check** (`supabase/migrations/20261204001200_budget_format_guard.sql`). **Not applied.** It needs your OK.
- Saves now send the app's format (`p_format`).
- With the migration, the database refuses any save from an app older than the budget. That covers stale tabs, old installed copies and queued offline edits, including apps from before this change, which count as format 4.
- It also refuses any save that would lower or remove a budget's format.
- Until it's applied, the first save on each page finds that the database doesn't recognise `p_format` yet and resends the old way. That happens once per page, and nothing is applied twice (tested).

## What it cannot protect against

1. **Apps already running older code.** This protection only exists in copies of the app that include it. A tab, installed app or offline copy from before 13C.2 behaves as it always did until it updates. With the database migration applied, its saves to a newer budget are refused. Without the migration, nothing stops it.
2. **Without the database migration, there is a small window.** A save already on its way when someone else upgrades the budget can still land. It is only ever a single field change, never a whole-budget save; the budget keeps its newer format, and nothing after it is sent. This is tested. The migration closes this gap.
3. **Undo and "restore an earlier version"** run inside the database and aren't covered by the new check. They reproduce exact past states rather than converting anything. They're only reachable from an app that has already opened the budget, which an older app no longer can.
4. **The reminders function.** Its copy of the model in the repo now skips newer budgets, but the deployed copy (version 7) doesn't have that yet. It only reads budgets and never writes them, so the worst case is a wrong reminder. Redeploy it before format 5 ships.
5. **Updates arrive gradually.** An installed app only checks for an update when opened or brought to the front. Copies of the app on GitHub Pages can take about 10 minutes to refresh.

## Releasing the expanded Net Worth model safely

1. Merge 13C.2 and let it reach people's devices. The longer the gap before step 4, the fewer old copies remain.
2. With your OK, apply the database migration. It changes no data: it replaces the save function, and existing apps keep working. After that, even apps from before 13C.2 can't overwrite a newer budget.
3. With your OK, redeploy the reminders function so its copy skips newer budgets.
4. Ship the Net Worth expansion as **format 5**:
   - Raise `VERSION` to 5 and add a forward migration from 4 to 5 in `migrate.js`.
   - Release the app first. Budgets only become format 5 when the new app saves them.
   - Rule for later phases: **any change an older app couldn't handle safely must raise `VERSION`.**
5. Test that existing budgets upgrade from 4 to 5 with a backup, and that the 4-to-5 conversion of kept edits replays correctly. The generic path for this is already tested here.

## Tests

| Suite | Result | New tests |
|---|---|---|
| Unit | 362 pass | 21 in `tests/format-guard.test.js` |
| Database (disposable local Postgres) | 113 pass | 11 in `tests/sql/format-guard.test.js` |
| Browser (fake Supabase, Chromium) | see the PR | 9 in `tests/browser/phase13c2.test.js` |

The new unit tests cover:
- older, current, missing, unreadable and newer versions;
- unknown fields at every level surviving load, edit and save, with only the changed field sent;
- stale writes and in-flight saves, against both the current database and the migrated one;
- offline reconnects and dropped live updates;
- kept edits from older and newer formats.

The new database tests cover:
- applying the migration over existing budgets with no changes;
- old-style two-argument saves still working;
- roles and household isolation unchanged;
- upgrade with a backup;
- every kind of stale save refused, with no history or backup written;
- no lowering or removing of the format;
- the error hint the app relies on.

The new browser tests cover:
- the update screen at 320 and 390 px, light and dark;
- opening another household from that screen;
- a live upgrade while editing;
- offline edits on reconnect;
- both Update now paths, with and without a new version published;
- importing a newer backup;
- the fallback for the database as it is today, and the save after the migration.

One bug was found and fixed while testing. If the app tried to save after it had already stopped for a newer budget, the earlier unsaved edit kept on the device was replaced.

Not done, as agreed: no merge, no deploy, no database migration applied, no new account types, and no change to draft PR #38. Not tested on a real iPhone.
