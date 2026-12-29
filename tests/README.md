# Tests

They drive the real page in a headless Chromium with Playwright (`pip install playwright && playwright install chromium`, plus `numpy` for the audio fixtures).

```bash
cd tests
python3 mkwav.py            # one-off: generates fake guitar recordings in tests/out/
python3 ui_core.py          # chapter 1, quizzes, drills, metronome, mobile layout
python3 ui_mic.py           # mic: tuner, chords string by string, scale runner
python3 ui_arpeggio.py      # arpeggio runner fed a C arpeggio
python3 ui_chapters.py      # every stop of chapters 2 to 4: puzzle, quiz, story switch, unlocking
python3 ui_basics.py        # First Steps (stops 20 to 25): new-player landing, optional gating, every puzzle and quiz, lesson review links
python3 ui_songs.py         # import a chart, play along, backing band, chord listening on a synthetic strum
python3 ui_drills3.py       # sprint, finger gym, triad grips, pentatonic boxes, CAGED, melody ear, locks
python3 ui_rhythm.py        # strum in time, rhythm reading, odd meters (tap input), scale timing, melody on the neck
python3 ui_feedback.py      # footer form builds a pre-filled GitHub issue link
python3 ui_tester.py        # tester build: unlocked, separate save, checklist, mic lab
python3 ui_analysis.py      # tempo, time signature, chart matching on synthetic songs
python3 ui_elec.py          # electric guitar pickups and tone lesson: selector, knobs, checklist, blind test
python3 ui_toolcue.py       # phone toolbar: the flashing wavy arrow shows while more buttons wait to the right
python3 ui_faq.py          # the FAQs questions stay hidden until the footer button is pressed
python3 ui_practice_fold.py # Practice on the map: own stage open, the others folded to two drills; ovals at the foot
python3 ui_pick.py          # strumming and fingerpicking drills in the tier lists and Daily tracks, drill-only metronome box
python3 ui_paths.py         # fret-path drills: animated neck walk, exact route, drill-only metronome box
python3 ui_fingers.py       # daily finger exercises: level question, ten per level, rotation
python3 ui_tuning.py        # DADGAD chord shapes and the tuning picker
python3 ui_finder.py        # sandbox chord finder
python3 ui_keychords.py     # sandbox chords in a key: numerals, spelling, borrowed chords, play through
python3 ui_profiles.py      # player profiles in Settings
python3 ui_cloud.py         # accounts: sign-in, sync, combining, deleting, access rules (needs the Firebase emulators, see the file)
python3 ui_cloud_qa.py      # accounts: regression checks for the QA findings (needs the Firebase emulators)
python3 ui_apple_web.py     # accounts: the website's own Sign in with Apple window
python3 ui_ios_reminder.py  # the daily reminder in the iPhone app
python3 ui_cast.py          # Chromecast sender + receiver (fake Cast framework)
- `ui_tuning.py`: DADGAD chord shapes, the tuning picker on Songs and in the jam, standard tuning untouched.
python3 ui_ai.py            # bring-your-own-model plumbing and the riff helper
python3 ui_coach.py         # AI coach: timing of synthetic takes, coach screen, tempo ladder, recorded take, chat
python3 ui_coach_memory.py  # AI coach: notes kept between sessions, answer buttons, chat surviving a reload
python3 ui_coach_extras.py  # AI coach extras: explain, daily tip, mistake drill, week plan, song charts, recap, read aloud
python3 ui_routine.py       # Daily routine from an agreed coach plan: ask first, parts with timers, ticks, repeat after day 7
python3 ui_routine_qa.py    # Daily routine: regression checks for the PR 43 QA findings
python3 ui_step_demo.py     # play-along for each routine step (notation, reading a step's words, measured pitch of bends), tempo progress, Daily with and without a model
python3 ui_step_demo_qa.py  # play-along steps: regression checks for the QA findings
python3 ui_step_demo_review.py # play-along, tempo and coach-led Daily: regression checks for the PR review findings
python3 ui_daily.py         # daily puzzles: new every day, Chord Fusion, Deep Cuts, streak, sharing, combining saves
python3 ui_neck.py          # neck memory: review schedule, map, review quiz; answering quizzes by playing the note
python3 ui_solo_loop.py     # looping a part of a song (band and recording), and the solo coach over jam tracks
python3 ui_ear_bend.py      # Call and Response, Bend Check, and synthetic notes and bends through the real pitch detector
python3 ui_adapt.py         # Adaptive story (detours, carry-over questions), song picks by genre, take comparison, voice input
python3 ui_coach_extras_qa.py  # AI coach extras: regression checks for the PR 39 QA findings
python3 ui_coach_here.py    # coach anywhere: ask box on Sandbox/Songs/Daily, sandbox prompts and positions, routine check-in, coach quiz, streak nudge
python3 ui_coach_here_qa.py # coach anywhere: regression checks for the review and QA findings
python3 ui_whole_hunt_qa.py  # whole app: regression checks for the bug hunt of 2026-12-24
python3 ui_whole_hunt2_qa.py # whole app: regression checks for the bug hunt of 2026-12-25
python3 ui_whole_hunt3_qa.py # whole app: regression checks for the third bug hunt, 2026-12-25
python3 ui_recording.py     # play along with an audio file: mark changes, follow, reload
python3 ui_import.py        # import a real PDF, a picture and a scanned PDF with the bundled readers and no network
python3 ui_ocr.py           # picture import: word boxes -> chords-over-lyrics text (synthetic)
python3 ui_strum.py         # strum check fed a C chord and a wrong chord
python3 ui_prefs.py         # daily practice and calendar, sandbox chord shapes, theme, left-handed
python3 ui_tour.py          # first-visit tour, skip and remember
python3 backup_qa.py        # progress backup: regression checks for the PR 44 QA findings
python3 globals.py          # no two scripts define the same global
python3 ui_ai_players.py    # each player's own AI model: ask for the main player's, approve, decline, stop sharing
python3 ui_ai_players_qa.py # regression checks for the same
python3 backup.py           # download progress (with the coach's notes, chat and plans) and import it in a fresh browser
python3 stress_quizzes.py   # thousands of generated questions per quiz type, plus answer checks
```

Set `FR_PAGE=/path/to/other.html` to test the bundled single-file build instead of `index.html`.
- `ui_live_tone.py`: live beat-by-beat feedback (live.js) and strum direction, muted strings and fret buzz (tone.js) on synthetic strums from `synth_strums.py`.
