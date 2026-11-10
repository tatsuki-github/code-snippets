import { asciiAt, viewOf } from './protocolBytes';

const bitWidths = new Map([[2, 8], [4, 16], [8, 32], [16, 32], [64, 64], [256, 8], [512, 16], [768, 32], [1024, 64], [1280, 64]]);

export function inspectNifti1Volume(header: Uint8Array) {
  if (header.length < 348) throw new RangeError('Truncated NIfTI-1 header');
  const view = viewOf(header);
  const little = view.getInt32(0, true) === 348;
  if ((!little && view.getInt32(0, false) !== 348) || asciiAt(header, 344, 4) !== 'n+1\0') {
    throw new SyntaxError('Expected a single-file NIfTI-1 header');
  }
  const rank = view.getInt16(40, little);
  if (rank < 1 || rank > 7) throw new SyntaxError('Invalid NIfTI-1 rank');
  const dimensions = Array.from({ length: rank }, (_, i) => view.getInt16(42 + i * 2, little));
  if (dimensions.some((dim) => dim < 1)) throw new SyntaxError('Invalid NIfTI-1 dimension');
  const datatype = view.getInt16(70, little);
  const bitpix = view.getInt16(72, little);
  if (bitWidths.get(datatype) !== bitpix) throw new SyntaxError('Unsupported NIfTI-1 datatype or bitpix');
  const dataOffset = view.getFloat32(108, little);
  if (!Number.isSafeInteger(dataOffset) || dataOffset < 352) throw new SyntaxError('Invalid NIfTI-1 vox_offset');
  const voxels = dimensions.reduce((n, dim) => n * BigInt(dim), 1n);
  return { endian: little ? 'little' : 'big', dimensions, datatype, dataOffset, dataBytes: (voxels * BigInt(bitpix / 8)).toString() };
}
