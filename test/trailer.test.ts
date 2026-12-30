import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorker } from '../worker/index'

const worker = createWorker()
const trailer = 'https://tagclaw.com/trailers/studio-zh.mp4'
const env = {
  ASSETS: {
    fetch: async (request: Request) => new Response(request.method === 'HEAD' ? null : new ReadableStream({
      start(controller) {
        for (const chunk of ['012', '345', '6789']) controller.enqueue(new TextEncoder().encode(chunk))
        controller.close()
      },
    }), { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '10', ETag: '"demo"' } }),
  },
} as unknown as TagClawWorkerEnv

test('a Studio trailer supports the first-byte probe, arbitrary seeks and suffix reads across chunks', async t => {
  // Node lacks the Workers-specific identity stream. Assert the advertised length as bytes flow.
  class FixedStream extends TransformStream<Uint8Array, Uint8Array> {
    constructor(length: number) {
      let written = 0
      super({
        transform(chunk, controller) { written += chunk.byteLength; controller.enqueue(chunk) },
        flush() { assert.equal(written, length) },
      })
    }
  }
  Object.defineProperty(globalThis, 'FixedLengthStream', { value: FixedStream, configurable: true })
  t.after(() => { Reflect.deleteProperty(globalThis, 'FixedLengthStream') })
  for (const [range, contentRange, body] of [
    ['0-1', '0-1', '01'], ['2-7', '2-7', '234567'], ['5-', '5-9', '56789'],
    ['8-19', '8-9', '89'], ['-3', '7-9', '789'], ['-99', '0-9', '0123456789'],
  ]) {
    const response = await worker.fetch(new Request(trailer, { headers: { Range: 'bytes=' + range } }), env)
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('Content-Range'), 'bytes ' + contentRange + '/10')
    assert.equal(response.headers.get('Content-Length'), String(body.length))
    assert.equal(response.headers.get('Accept-Ranges'), 'bytes')
    assert.equal(await response.text(), body)
  }
})

test('unsatisfiable ranges return 416 while HEAD, full and mismatched If-Range requests stay intact', async () => {
  for (const range of ['10-', '3-2', '-0']) {
    const response = await worker.fetch(new Request(trailer, { headers: { Range: 'bytes=' + range } }), env)
    assert.equal(response.status, 416)
    assert.equal(response.headers.get('Content-Range'), 'bytes */10')
    assert.equal(await response.text(), '')
  }
  const head = await worker.fetch(new Request(trailer, { method: 'HEAD' }), env)
  assert.equal(head.headers.get('Accept-Ranges'), 'bytes')
  assert.equal(await head.text(), '')
  for (const headers of [{}, { Range: 'bytes=0-1', 'If-Range': '"old"' }, { Range: 'bytes=0-1,3-5' }]) {
    const full = await worker.fetch(new Request(trailer, { headers }), env)
    assert.equal(full.status, 200)
    assert.equal(await full.text(), '0123456789')
  }
})
