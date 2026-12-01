import { DepthUnprojector } from './unproject.js?v=beam';

let unprojector;
self.onmessage = ({ data: { frame, reuse } }) => {
  unprojector ??= new DepthUnprojector(frame.width, frame.height);
  if (reuse) unprojector.samples = reuse;
  const samples = unprojector.unproject(frame);
  self.postMessage({ rgba: frame.rgba, depthRGBA: frame.depthRGBA, samples }, [
    frame.rgba.buffer, frame.depthRGBA.buffer, samples.positions.buffer, samples.colors.buffer,
  ]);
};
