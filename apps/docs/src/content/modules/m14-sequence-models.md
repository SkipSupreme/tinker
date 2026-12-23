---
course: ml-math
arc: arc-3-transformers
order: 14
title: "Predicting the next letter"
summary: "You start by counting which letter follows which, and keep improving the guess until you hit a problem only attention can solve."
status: shipped
estimatedMinutes: 390
prereqs: [m12-backpropagation, m13-training-dynamics]
conceptsCovered:
  [
    token-vocab,
    chain-rule-prob,
    bigram-table,
    nll-loss,
    perplexity,
    temperature,
    embedding-matrix,
    fixed-context-mlp,
    rnn-cell,
    bptt,
    vanishing-exploding,
    sequential-bottleneck,
  ]
endgameConnection: 'We started with a table that knew one character of context, expanded it to a window of k characters, then to a vector that (in theory) carries everything. In practice it carries about ten characters before fading. Next, we stop trying to carry the past and learn to query it instead.'
---
