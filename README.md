# Banana Game

A simulation of what happens if you re-run flaky tests until they pass,
versus the policy of fixing flaky tests when you are bitten by them,
even if your change wasn't the cause of the flake.

Spelling out the analogy:

* Monkeys: that's us, the developers on the project!
* Bananas (yellow circles): these are the bugs we naturally and unknowingly leave behind when we make a change
* The goal: run across the field without hitting a banana! Each time you do, you've successfully delivered a change.

**▶ [Try it on GitHub Pages](https://jfuerth.github.io/monkey-game/)**

## Running locally

```sh
npm start
```

Then open http://localhost:8000.
