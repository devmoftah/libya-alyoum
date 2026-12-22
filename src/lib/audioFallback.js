// iPhones before iOS 26 can encode video in the browser but not audio.
// These two helpers fill that gap; newer phones never load them.
import * as MB from 'mediabunny';

/** Makes sure AAC can be written: the phone's own encoder when it has one, otherwise a bundled one. */
let once = null;
export const ensureAac = () => once ||= (async () => {
  if (await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192e3 })) return;
  const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
  registerAacEncoder();
})().catch(err => { once = null; console.error(err); });

/** Copies the clip's AAC sound into a plain .aac file and lets the page's audio decoder read it. */
export async function decodeWithoutWebCodecs(track, ctx) {
  const target = new MB.BufferTarget();
  const out = new MB.Output({ format: new MB.AdtsOutputFormat(), target });
  const src = new MB.EncodedAudioPacketSource('aac');
  out.addAudioTrack(src);
  await out.start();
  const decoderConfig = await track.getDecoderConfig();
  let first = null;
  for await (const p of new MB.EncodedPacketSink(track).packets()) {
    first ??= p.timestamp;
    await src.add(p.clone({ timestamp: p.timestamp - first }), { decoderConfig });
  }
  src.close();
  await out.finalize();
  return { buffer: await ctx.decodeAudioData(target.buffer), timestamp: first ?? 0 };
}
