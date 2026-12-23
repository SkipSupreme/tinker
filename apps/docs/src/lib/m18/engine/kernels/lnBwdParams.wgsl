// LayerNorm backward: dGamma / dBeta branch.
//   Inputs : dy [rows, d], x [rows, d], stats [rows] = (μ, 1/σ) from lnBwd,
//            which has to run first
//   Outputs: dGamma [d] (write), dBeta [d] (write)
//   Math   : dγ_k = Σ_r dy_rk · z_rk and dβ_k = Σ_r dy_rk, where z = (x − μ)/σ.
// Each thread handles one column k, summing over all rows. Dispatch ceil(d/WG)
// workgroups; with d=64 a single workgroup is enough.

const WG: u32 = 64u;

@group(0) @binding(0) var<storage, read>          dy:     array<f32>;
@group(0) @binding(1) var<storage, read>          x:      array<f32>;
@group(0) @binding(2) var<storage, read_write>    dGamma: array<f32>;
@group(0) @binding(3) var<storage, read_write>    dBeta:  array<f32>;
@group(0) @binding(4) var<uniform>                dims:   vec4<u32>; // (rows, d, _, _)
@group(0) @binding(5) var<storage, read>          stats:  array<vec2<f32>>;

@compute @workgroup_size(WG)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let k = gid.x;
  let rows = dims.x; let d = dims.y;
  if (k >= d) { return; }

  var ag: f32 = 0.0;
  var ab: f32 = 0.0;
  for (var r: u32 = 0u; r < rows; r = r + 1u) {
    let gy = dy[r * d + k];
    ag = ag + gy * (x[r * d + k] - stats[r].x) * stats[r].y;
    ab = ab + gy;
  }
  dGamma[k] = ag;
  dBeta[k]  = ab;
}
