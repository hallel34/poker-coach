# Practice-table engine — bugs found by the math tests (2026-11-29)

Found by the deterministic tests in `tests/run-tests.mjs` ("practice table: …").
Per the brief (task 8), they are **reported, not fixed**. Each is a `known(...)`
check: it prints `⚠ KNOWN BUG` and keeps the suite green, and it FAILS once the
bug is fixed, so it gets turned into a normal test then.

What is fine: chips are never created or lost (2,000 seeded hands), the pot
always equals the sum of the bets on every street, fold-wins pay exactly the
pot, split pots split it (odd chip to one winner), all-in with equal stacks runs
the board out and pays the whole pot.

## T-1 · No side pots
A player all-in for less than the others can win chips they never covered.
Test: hero all-in for 100 with aces, two bots each put in 500. The hero should
win the main pot (315); the engine gives the hero all 1,115.
Happens whenever a shorter all-in is called and the others keep betting into
each other. Touches only the practice table (play money), not lessons or drills.
Fix (proposal): build pots by contribution levels at showdown; return an
uncalled bet to its owner.

## T-2 · "Raise" facing a big all-in puts in less than the call
Facing an all-in bigger than the preflop 3-bet size (90), `raise` raises "to 90",
which is less than the amount to call, and the hand goes on as if it were a call.
Test: hero all-in for 200, big blind presses raise → puts in 90.
In a 5,000-hand seeded simulation with random hero play it happened 46 times
(31 by bots). Fix (proposal): a raise that is not above the bet to call becomes
a call (or the raise button is hidden there).
