// Only the layout emitted by scripts/chair.py. No graph traversal, material
// programs, skinning, or copies of the BIN chunk. Reject incompatible exports.
/** @param {ArrayBuffer} buffer */
export function staticMesh(buffer) {
  const header = new Uint32Array(buffer, 0, 5);
  if (header[0] !== 0x46546c67 || header[1] !== 2 || header[2] !== buffer.byteLength || header[4] !== 0x4e4f534a) {
    throw new Error('Expected binary glTF 2');
  }
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, header[3])));
  const start = 28 + header[3];
  const { attributes, indices } = doc.meshes[0].primitives[0];
  /** @param {number} id @param {number} size */
  function attribute(id, size) {
    const a = doc.accessors[id];
    const v = doc.bufferViews[a.bufferView];
    const index = size === 1;
    if (v.byteStride || a.sparse || v.buffer || a.componentType !== (index ? 5123 : 5126) ||
        a.type !== (index ? 'SCALAR' : 'VEC' + size)) throw new Error('Unexpected mesh layout');
    const ArrayType = index ? Uint16Array : Float32Array;
    return { data: new ArrayType(buffer, start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * size), size };
  }
  return {
    position: attribute(attributes.POSITION, 3), normal: attribute(attributes.NORMAL, 3),
    uv: attribute(attributes.TEXCOORD_0, 2), index: attribute(indices, 1),
  };
}
