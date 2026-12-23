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

/** Copies the sound between from…to into a small file of its own and lets the page's audio decoder read it.
 *  Returns {buffer, at}: `at` is where the buffer begins, counted from `from`. */
export async function decodeWithoutWebCodecs(track, ctx, from, to) {
  const codec = await track.getCodec();
  const format = codec === 'mp3' ? new MB.Mp3OutputFormat() : codec === 'flac' ? new MB.FlacOutputFormat() : new MB.AdtsOutputFormat();
  const target = new MB.BufferTarget();
  const out = new MB.Output({ format, target });
  const src = new MB.EncodedAudioPacketSource(codec);
  out.addAudioTrack(src);
  await out.start();
  const decoderConfig = await track.getDecoderConfig();
  const sink = new MB.EncodedPacketSink(track);
  let p = (await sink.getPacket(from)) ?? (await sink.getFirstPacket());
  const first = p?.timestamp ?? from;
  for (; p && p.timestamp < to; p = await sink.getNextPacket(p)) await src.add(p.clone({ timestamp: Math.max(0, p.timestamp - first) }), { decoderConfig });
  src.close();
  await out.finalize();
  return { buffer: await ctx.decodeAudioData(target.buffer), at: first - from };
}
