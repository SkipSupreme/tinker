---
course: ml-math
arc: arc-3-transformers
order: 16
title: "The transformer block"
summary: "Attention, a small network, and two shortcuts around them. Stack four of those and you have a GPT."
status: shipped
estimatedMinutes: 75
prereqs: [m13-training-dynamics, m14-sequence-models, m15-attention]
conceptsCovered:
  [
    pre-ln-block,
    post-ln-block,
    residual-stream,
    position-wise-ffn,
    four-x-expansion,
    gelu-activation,
    sub-layer-dropout,
    pre-vs-post-ln-gradient,
    block-parameter-budget,
    block-flops,
    stacked-blocks,
    depth-specialization,
    final-layer-norm,
    unembedding,
    weight-tying,
    full-forward-pass,
    model-parameter-budget,
    bigram-as-zero-layer,
  ]
endgameConnection: 'Tokens at the bottom. Attention and MLPs in the middle. Unembedding at the top. Bigram NLL on the outside. Stack N, train with Adam, warm up the LR. That is GPT: there is nothing else.'
---
