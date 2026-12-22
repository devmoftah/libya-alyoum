import { StreamTarget } from 'mediabunny';

/** Collects the finished file in pieces that the browser can keep outside the page's memory,
 *  so a long video does not have to fit in RAM twice on an iPhone. */
export class BlobTarget {
  parts = []; size = 0; patches = []; type;
  constructor(type) {
    this.type = type;
    this.stream = new StreamTarget(new WritableStream({ write: c => this.write(c) }), { chunked: true, chunkSize: 4 * 1024 * 1024 });
  }
  write({ data, position }) {
    const end = position + data.byteLength;
    if (position > this.size) { this.parts.push(new Blob([new Uint8Array(position - this.size)])); this.size = position; }
    if (position < this.size) this.patches.push({ position, blob: new Blob([data.slice(0, Math.min(data.byteLength, this.size - position))]) });
    if (end > this.size) { this.parts.push(new Blob([data.slice(Math.max(0, this.size - position))])); this.size = end; }
  }
  blob() {
    let b = new Blob(this.parts, { type: this.type });
    for (const { position, blob } of this.patches) b = new Blob([b.slice(0, position), blob, b.slice(position + blob.size)], { type: this.type });
    return b;
  }
}
