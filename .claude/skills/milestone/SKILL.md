---
name: milestone
description: Build, check and review the next milestone.
disable-model-invocation: true
---
1. Read SPEC.md and PLAN.md. Take the next unfinished milestone only.
2. Write a failing test, then the simplest code that passes it.
3. Run all tests, the linter and type checks. Fix any failures.
   If the same check fails 3 times, stop and explain why.
4. Send the milestone and list of changed files to the reviewer agent.
5. Verify its findings. Fix the real ones and rerun all checks.
6. Tick off the milestone in PLAN.md and commit.
7. Stop. Tell me how to try it, in 3 lines or fewer.
