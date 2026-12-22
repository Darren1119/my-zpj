Day to day I switch between CC and codex a lot, but if you asked me where exactly they differ, my sense of it was always pretty fuzzy. Each has its handier moments, yet I couldn't quite put the difference into words. So this time I gave them the same job and watched.

The job is a real one from my own product, Paige: within a single product, near-synonymous field names often get a different wording on each page — 手机号, 电话, 联系电话 are the same thing, and so are 用户名 and 账号 — and I wanted them unified. I made two copies of Paige, gave one to CC and one to codex, fed them the exact same prompt, and added one hard rule: don't break any of the existing 523 test assertions.

Both came back telling me every test passed.

That's table stakes for an LLM, so I checked it myself, going into each folder and running the whole suite. It mostly held up: both had all thirteen suites green, and both had a few more than my original baseline, which means they really did add tests and didn't break anything. Neither touched the rendering layer or the pile of old version files. On the surface, a tie.

But then I tried the same input on both: 手机号, 电话, 地址.

{{media-01}}

CC produced Phone, Phone, Address — the names are unified, but it left two identical Phone fields, unmerged. codex produced Phone, Address — it treated 手机号 and 电话 as the same thing and merged them into one.

One only renames, the other renames and dedupes. Each has its own problem.

codex's is more thorough, but if I'd deliberately listed 手机号 and a landline as two separate fields, it would have merged them away. CC won't drop a field, but it leaves a duplicate, two Phones sitting side by side in the form. And the check CC wrote for itself only looks at whether each field name is the canonical term; both Phones count as canonical, so it looks at those two duplicates and reports no problem. The duplicate it created, its own check can't catch.

Both suites were fully green, but the moment you try a concrete input, codex clearly handles more than CC. Green tests don't mean it's actually done — something I've tried on my own product many times, and this time just pointed at the two of them.

Worth talking about how each got to all-green, which tells you more than the result does.

While running tests midway, codex caught two bugs in code it had just written: one where Chinese got replaced twice, 联系电话 turning into 联系联系电话; one where it translated plain Chinese column names it shouldn't have. It found them, fixed them, and re-ran.

CC hit a failing test, and instead of forcing the code to pass, it investigated, worked out that the failure was a design constraint — a low-level function deliberately doesn't translate Chinese, because translating would break another old test — and then changed its own test. When either said it was done, it was because it had run it green, not because it had finished writing.

Before touching anything, both read the code first, and both settled the one uncertain point (which canonical term to use) on their own, without coming back to ask me. CC ran the full suite first as a baseline, to see where it was starting from. codex read more broadly, going through seven or eight files before it moved, and at the end it reviewed its own diff to confirm it hadn't touched the old versions or the rendering.

The time gap was big. codex took thirteen minutes, CC was a fair bit faster. codex is slow because it goes broad, catches its own bugs, and dedupes; CC is fast because it narrowed the scope, and it explained why. One small thing: codex shows its elapsed time at the top of the conversation, CC at the bottom — one lets you see the cost on the way in, the other tells you only after you've read it.

On balance, both have their pros and cons. codex's dedup is solid but carries the risk of merging a field I wanted; CC not dropping fields is right, but it left a duplicate it can't catch. The version I'd want is CC's not-dropping-fields, plus a check that catches "a duplicate appeared after normalization" and flags it for me to decide, rather than quietly keeping it or quietly merging it.

This kind of thing is a pure black box, and it's something I need to watch for when I build products, and definitely avoid.

Overall I came away with a clearer read on what the two of them are actually like. There's no substitute for trying it.

Next I'll think more about how to steer around their problems in daily use. That's it for this one.
