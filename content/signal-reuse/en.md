At some point in Paige I needed the model to read a PRD and produce a structured page plan. My first instinct was to write the parsing myself: pull the JSON out of the model's text, handle all the ways it doesn't follow the format. Halfway through I stopped, because other people had already done this, and done it better.

Getting a model to reliably emit valid JSON is a generic problem. There's a pile of mature tools for it: Instructor, BAML, and most models ship a JSON mode of their own. Hand-rolling my own parser was just re-walking a path others had already cleared. So I deleted it, used DeepSeek's JSON mode, and saved the effort for something else.

But it got me thinking about a more general question: which things should you just take off the shelf, and which shouldn't you.

The line became practical: if an existing tool solves the generic part well enough, I should use it. Structured output is plumbing. Paige's own work is PageModel, the design-system mapping, the renderer, page-type recipes, evaluators, and failure logs. No general framework knows how my B2B pages should be split or how my design rules should land in MasterGo layers and frontend components.

I also looked at broader generation frameworks like MetaGPT. They are useful at producing documents, code, or PRDs from a prompt, but Paige needed something narrower: validation, metrics, and proof that an operation actually landed. Adopting a full framework would save some generation work while weakening the reliability layer I was trying to build.

So in the end I adopted nothing wholesale. Use off-the-shelf where you can, build the core yourself, join the two with clean interfaces.

The two easiest traps in building a product: one is writing everything yourself, which is slow and often worse than what's already out there. The other is grabbing a framework wholesale to save time, which is fast but leaves your thing indistinguishable from everyone else's. The hard part isn't the coding. It's telling these two apart: what you can use freely, and what's actually yours. Get that right and you have a shot at making something others don't have.
