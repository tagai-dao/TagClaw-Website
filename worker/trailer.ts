// Workers sets Content-Length from the body. FixedLengthStream keeps range responses
// seekable without buffering an entire trailer in the isolate for every request.
declare const FixedLengthStream: new (length: number) => ReadableWritablePair<Uint8Array, Uint8Array>

export async function serveTrailer(request: Request, asset: Response): Promise<Response> {
  if (asset.status !== 200 || !asset.headers.get('Content-Type')?.startsWith('video/mp4')) return asset
  const headers = new Headers(asset.headers)
  headers.set('Accept-Ranges', 'bytes')
  const match = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range') ?? '')
  const validator = request.headers.get('If-Range')
  if (!asset.body || request.method !== 'GET' || !match || !(match[1] || match[2])
    || (validator && validator !== headers.get('ETag'))) {
    return new Response(asset.body, { headers })
  }

  // ASSETS normally supplies a length. A lengthless upstream still needs a valid total.
  const blob = headers.has('Content-Length') ? null : await asset.blob()
  const size = blob?.size ?? Number(headers.get('Content-Length'))
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start > end || start >= size) {
    if (!blob) await asset.body.cancel()
    headers.set('Content-Range', 'bytes */' + size)
    headers.delete('Content-Length')
    return new Response(null, { status: 416, headers })
  }

  const length = end - start + 1
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  headers.set('Content-Length', String(length))
  if (blob) return new Response(blob.slice(start, end + 1), { status: 206, headers })

  let offset = 0
  const slice = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      const next = offset + chunk.byteLength
      if (next > start) controller.enqueue(chunk.subarray(Math.max(0, start - offset), end + 1 - offset))
      offset = next
      if (offset > end) controller.terminate()
    },
  })
  const body = asset.body.pipeThrough(slice).pipeThrough(new FixedLengthStream(length))
  return new Response(body, { status: 206, headers })
}
