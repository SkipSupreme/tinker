// What the engine does when the GPU lets it down. scripts/m18/check-engine.mjs
// checks the arithmetic, on a real one.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { M18_CONFIG } from './config';
import { GpuGone } from './core';
import { Engine } from './engine';

/** A GPU that takes everything and answers nothing. */
function silentGpu({ refuses = '' } = {}) {
  let lose = (_: { reason: string; message: string }) => {};
  const state = { live: 0, destroyed: false };
  const scopes: string[] = [];
  const device = {
    lost: new Promise((done) => (lose = done)),
    addEventListener() {},
    pushErrorScope() {},
    createShaderModule: ({ label }: { label: string }) => void scopes.push(label),
    createComputePipeline: () => ({}),
    popErrorScope: async () => (scopes.at(-1) === refuses ? { message: 'no' } : null),
    createBuffer() {
      state.live++;
      let isLive = true;
      return { mapAsync: () => new Promise(() => {}), unmap() {}, getMappedRange: () => new ArrayBuffer(4), destroy: () => isLive && ((isLive = false), state.live--) };
    },
    createCommandEncoder: () => ({ copyBufferToBuffer() {}, finish() {} }),
    queue: { submit() {}, writeBuffer() {} },
    destroy: () => (state.destroyed = true),
  };
  vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => ({ requestDevice: async () => device }) } });
  return { state, lose: () => lose({ reason: 'unknown', message: 'it crashed' }) };
}
beforeEach(() => {
  vi.stubGlobal('GPUBufferUsage', {});
  vi.stubGlobal('GPUMapMode', {});
});
afterEach(() => vi.unstubAllGlobals());

describe('Engine', () => {
  it('gives the GPU back when it refuses a shader', async () => {
    const { state } = silentGpu({ refuses: 'gelu' });
    await expect(Engine.create(M18_CONFIG)).rejects.toThrow('gelu.wgsl: no');
    expect(state.destroyed).toBe(true);
  });

  it.each([{ dModel: 128 }, { contextLen: 65 }])('refuses a model that its shaders would only do half of: %o', async (more) => {
    silentGpu();
    await expect(Engine.create({ ...M18_CONFIG, ...more })).rejects.toThrow(RangeError);
  });

  // Safari never answers once its GPU process has crashed.
  it('stops waiting for numbers when the GPU is gone', async () => {
    const { state, lose } = silentGpu();
    const engine = await Engine.create(M18_CONFIG);
    const table = engine.alloc([4]);
    const reading = engine.readTensor(table);
    lose();
    await expect(reading).rejects.toThrow(GpuGone);
    expect(state.live).toBe(1);
  });
});
