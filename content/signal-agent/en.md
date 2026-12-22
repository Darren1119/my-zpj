For a while I also mixed up “adding a bigger model” with “building an agent.” While building Paige's PRD-reading part, I had to separate the two.

If I hand a whole PRD to a strong model and ask it to output pages and fields in one shot, that is useful. But it is still a one-time transformation: input in, output out, done. There is no adjustment based on what the system actually produced.

So what makes it an agent? The loop. Paige doesn't read a PRD by feeding the requirement to the model and calling it a day. It plans first, breaking the whole requirement into a handful of ordered pages and what each must satisfy; then it generates; then it takes the result back to the requirement and checks point by point, is coverage complete, which page dropped a field, which one got its type wrong; whatever falls short gets filled and revised; then checked again. Round and round until it's met. What makes it an agent isn't any single step being clever, it's that it decides the next step from the actual result of the last one.

{{media-01}}

Anthropic's piece on building agents draws this line clearly. They split these systems into two kinds. One is the workflow, where the model is strung through fixed code paths, walking a route laid out in advance. The other is the agent, where the model decides, from the environment's feedback, what tool to call next and which path to take. The difference isn't model size; it's whether the path is hardcoded or chosen by the model as it goes. Paige's PRD reading is the latter: whether to revise again this round, and where, isn't a script I wrote ahead of time, it's something known only after the judge finishes checking.

Their piece also has a pattern that maps almost exactly onto Paige, called evaluator-optimizer: one part generates, another evaluates, and the evaluation feeds back so the generator produces another version, back and forth. In my loop the model handles understanding and generation, and a deterministic judge finds the flaws, computes coverage, and points out what wasn't met. The model produces, the judge gates, and the gate's verdict drives the model to produce again. Same shape.

The useful warning for Paige is simple: don't turn everything into a loop. Loops are slower, pricier, and harder to debug. The part of Paige that needs one is PRD reading, because requirements are open-ended and can't be fully enumerated ahead of time. Generation and validation run faster and steadier as fixed paths.

So to judge whether something is an agent, I no longer look at how big a model it's wired to. I look for the loop of act, observe, decide. And I've picked up a second judgment alongside it: whether this place even needs that loop. Often the answer is no, and then you just use a fixed path honestly, instead of strapping a brain on for the sake of sounding advanced.
