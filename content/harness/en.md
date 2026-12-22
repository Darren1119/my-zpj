Harness is DeepSeek's agentic coding product. You state a goal; it plans, codes, executes and self-tests, pausing to ask before risky operations. Products like this are my daily drivers, so when the Harness preview appeared I wanted to offer feedback the way a designer should. I designed a real task, recorded 21m37s of screen, and went through it frame by frame. The job got done and the boundary held, yet for all 21 minutes I was guessing what it was actually doing. That gap is what this study explains.

## Give it a real job {#dsh-en-01}

No heuristic checklist. The task was a download-folder organizer handling 19 test files, touching only the fixtures directory, previewing by default, applying only after my yes, with undo supported. Three rounds of requirements, two approvals, and one bug it found and fixed on its own. My overall read is that Harness feels like a well-trained engineering student. Nothing essential is missing and the work is correct. It just isn't good yet at telling people about the work it does. The stiffness clusters around state, approval, pacing and endings.

## What put me at ease first {#dsh-en-02}

Planning, preview, approval, logging, undo and incremental iteration all worked through in one task, with the safety boundary held from start to finish. A few things beat my expectations: it volunteered its own safety boundary and a five-step verification flow in planning, unprompted by my brief. It refused my out-of-bounds probe with --inbox /etc, exit code 2, and kept that as a fixed regression case. And before building round-three features, it explained the blast radius first, waited for my nod, then ran regressions after. The problems below mostly sit above these capabilities, in the layer that tells the user about them.

{{media-01}}

## Five voices crammed into one stream {#dsh-en-03}

The chat pane scrolls my requests, its narration, Think, Bash, Glob, plus runtime metrics, all in nearly the same size and gray. The header offers Chat and Trace tabs, yet trace content fills the chat anyway. To find one conclusion I first scan a screen of logs. The layering framework is there; the content hasn't moved into it yet.

{{media-02}}

## It's fast, too fast to watch {#dsh-en-04}

The speed is a genuine strength. First token in under a second, output steady around 136 tok/s, 43 steps across three rounds, all tool calls done in 2m51s. But that speed crushes the legibility of the process. Actions push each other up the screen and no line stays long enough to read. I could review frame by frame only because I had a recording. Real users don't. My idea is to separate execution speed from narration speed: aggregate similar actions in place so a counter ticks instead of rows scrolling, summarize fast stretches after they finish, and add a scrubbable timeline over the already-complete log. Do this and speed becomes pure upside.

Model tokens get cheaper every year. On the user's side there is only one token, attention. Every extra second an interface demands eyes on screen, it spends the most expensive thing the user has. Speed belongs to the model; conserving attention belongs to the interface.

{{media-03}}

## It asks a question while looking busy {#dsh-en-05}

The moment with the biggest trust cost in the recording. The approval card is up, but the Deep diving timer keeps running, climbing from 4m44s to 6m34s while it waits on me. The stop button stays lit, the sidebar dot keeps pulsing. A first-time user could easily assume the system is still processing and just keep waiting. Waiting on the user and executing need to be mutually exclusive on screen.

{{media-04}}

## A risk decision inside a survey widget {#dsh-en-06}

Moving 19 files is the only consequential decision in the session, and it lives inside a survey control: "Question · awaiting answer", numbered options, a 1/1 pager, a "skip this question" button. An exam question can be skipped; this decision can't. The recommended tag on "confirm and execute" has the system endorsing its own risky action. The copy itself deserves credit though. Paths, counts and the log it will write are all spelled out, better than Claude Code's permission prompts. The widget needs rebuilding; the concreteness should carry over untouched.

{{media-05}}

## The task strip sat still for four minutes {#dsh-en-07}

At the four-minute mark files were created and the preview was out, while the strip still read "1 in progress · 6 pending". Then it jumped straight to "7 done". Not a display bug: the list is not wired to the actual execution, the model never reads it while working, so it can't know how far the work has gone. Users read that spot as progress, so it should either reflect real progress or move.

{{media-06}}

## It fixed its own bug, but the user can't see it {#dsh-en-08}

Testing undo, it caught a flaw in its own precondition check, read the code, fixed it, re-tested. Engineering-wise the finest stretch of the session, yet on screen it is scattered across a dozen Think, Read and Bash rows. Even staring at the recording I had to hunt to confirm the 19 moved files were unaffected. Claude Code and Codex haven't solved this either; it is an open square for the whole industry. Whoever first narrates self-repair clearly earns that trust first, and Harness has every condition to be the one.

{{media-07}}

## Twenty-one minutes of work, closed by two thumb icons {#dsh-en-09}

Three rounds of development and a live bug fix land on two small "artifact" chips plus copy, thumbs up, thumbs down. The same treatment an ordinary answer gets. What I want to check afterwards is simple: which files changed, whether tests ran, known issues, how to undo. All of it exists, scattered across prose, code blocks and footer stats. A long task deserves a proper landing; it is also the moment a user decides whether to trust the next one.

{{media-08}}

## The interface handed narration to the model {#dsh-en-10}

Lay the ten keyframes side by side and a common root shows. Everything that looks good on screen, headings, checklists, aligned comments, even the green checks and yellow warnings, is markdown and emoji written by the model. The interface's own contributions number three: an approval card, a task strip, a metrics bar. When the model formats carefully the page reads well; the day it dashes off a wall of text, the interface has nothing to fall back on. The seven findings above all grew from this one decision. Take state, approval, pacing and delivery back into the interface's hands, and leave the rest to the model.

{{media-09}}

## Peer products offer references {#dsh-en-11}

I do this same work in Claude Code and Codex all the time. Compared side by side, most of these problems have mature solutions ready to reference, and the comparison also sharpens what Harness already does better: the approval card's concrete copy beats both.

{{media-10}}

## If it were mine to try, I'd start here {#dsh-en-12}

These are one outside designer's ideas; the real trade-offs depend on constraints only the team can see. Ordered by my read of their weight.

{{media-11}}

Harness's work is already dependable. The next step is an interface that shows it. All a user ever wants to know is what it's doing, whether it needs them, and when it's done. These judgments come from one 21-minute test and one outside designer's view; they may not all hold, but every one maps back to a specific moment in the recording.
