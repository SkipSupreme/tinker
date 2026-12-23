// How long is a list of numbers? Square them all and add them up, and the root of that is
// how far it is from zero.
//   Input : g [N], the gradient of one table of weights
//   Output: out[outIdx], its sum of squares
// This runs once for each of the 36 tables. JavaScript adds up the 36 sums and takes the
// root, and that's the length of the whole gradient.
// One workgroup does a whole table. Each of its 64 threads takes every 64th number, and
// then they add up what they have in pairs.

const WG: u32 = 64u;

@group(0) @binding(0) var<storage, read>          g:    array<f32>;
@group(0) @binding(1) var<storage, read_write>    out:  array<f32>;
@group(0) @binding(2) var<uniform>                dims: vec4<u32>; // (N, outIdx, _, _)

var<workgroup> red: array<f32, WG>;

@compute @workgroup_size(WG)
fn main(@builtin(local_invocation_id) lid: vec3<u32>) {
  let local = lid.x;
  let N = dims.x; let outIdx = dims.y;

  var partial: f32 = 0.0;
  var i: u32 = local;
  loop {
    if (i >= N) { break; }
    let v = g[i];
    partial = partial + v * v;
    i = i + WG;
  }
  red[local] = partial;
  workgroupBarrier();

  var step: u32 = WG / 2u;
  loop {
    if (step == 0u) { break; }
    if (local < step) { red[local] = red[local] + red[local + step]; }
    workgroupBarrier();
    step = step / 2u;
  }

  if (local == 0u) { out[outIdx] = red[0]; }
}
