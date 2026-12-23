---
course: ml-math
arc: arc-1-prereq-math
order: 6
title: "Calculus with many variables"
summary: "Which way is uphill when there are a million directions to choose from? You leave with the gradient and your first backward pass."
status: shipped
estimatedMinutes: 150
prereqs:
  - m5-calculus
conceptsCovered:
  - partial-derivative
  - gradient
  - directional-derivative
  - jacobian
  - multi-chain-rule
endgameConnection: "loss.backward() computes the gradient of loss with respect to every parameter. That's the Jacobian-vector product you're about to implement."
---
