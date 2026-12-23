// Matrix multiplication with the second matrix turned on its side. C = A · Bᵀ.
//   A: [M, K], B: [N, K], C: [M, N], row by row.
// Once in a step it compares the 64 numbers at every place with the 65 rows of the
// embedding, and that makes the scores. The other 16 runs are in the backward pass. There
// it takes the blame for what came out of a layer and hands it to what went in.

const TILE: u32 = 16u;

@group(0) @binding(0) var<storage, read>          A:    array<f32>;
@group(0) @binding(1) var<storage, read>          B:    array<f32>;
@group(0) @binding(2) var<storage, read_write>    C:    array<f32>;
@group(0) @binding(3) var<uniform>                dims: vec4<u32>; // (M, K, N, _)

var<workgroup> aTile: array<f32, 256>;
var<workgroup> bTile: array<f32, 256>;

@compute @workgroup_size(16, 16, 1)
fn main(
  @builtin(workgroup_id) gid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>,
) {
  let M = dims.x; let K = dims.y; let N = dims.z;
  let row = gid.y * TILE + lid.y; // index into M
  let col = gid.x * TILE + lid.x; // index into N

  var sum: f32 = 0.0;
  let nTiles = (K + TILE - 1u) / TILE;

  for (var t: u32 = 0u; t < nTiles; t = t + 1u) {
    let kA = t * TILE + lid.x;
    let aIdx = lid.y * TILE + lid.x;
    if (row < M && kA < K) { aTile[aIdx] = A[row * K + kA]; } else { aTile[aIdx] = 0.0; }
    // bTile[k, c] = B[c, k], so the sum below is the same as in matmul.wgsl.
    let cInTile = lid.x;
    let kInTile = lid.y;
    let nLocal = gid.x * TILE + cInTile;
    let kLocal = t * TILE + kInTile;
    if (nLocal < N && kLocal < K) {
      bTile[kInTile * TILE + cInTile] = B[nLocal * K + kLocal];
    } else {
      bTile[kInTile * TILE + cInTile] = 0.0;
    }
    workgroupBarrier();

    for (var k: u32 = 0u; k < TILE; k = k + 1u) {
      sum = sum + aTile[lid.y * TILE + k] * bTile[k * TILE + lid.x];
    }
    workgroupBarrier();
  }

  if (row < M && col < N) { C[row * N + col] = sum; }
}
