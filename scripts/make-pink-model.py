"""Keep the LAP frog mesh exactly; recolor only yellow skin in its PBR albedo."""
from pathlib import Path
from io import BytesIO
import colorsys
import json
import struct
from PIL import Image

root = Path(__file__).resolve().parents[1]
raw = (root / 'public/models/frog.glb').read_bytes()
json_size = struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:20 + json_size])
bin_start = 20 + json_size
bin_size = struct.unpack_from('<I', raw, bin_start)[0]
binary = bytearray(raw[bin_start + 8:bin_start + 8 + bin_size])
recolored = {}
for material in doc['materials']:
    reference = material.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if not reference:
        continue
    texture_index = reference['index']
    if texture_index in recolored:
        reference['index'] = recolored[texture_index]
        continue
    texture = doc['textures'][texture_index]
    image = doc['images'][texture['source']]
    view = doc['bufferViews'][image['bufferView']]
    offset = view.get('byteOffset', 0)
    pixels = Image.open(BytesIO(binary[offset:offset + view['byteLength']])).convert('RGBA')
    result = []
    for red, green, blue, alpha in pixels.getdata():
        hue, saturation, value = colorsys.rgb_to_hsv(red / 255, green / 255, blue / 255)
        # Exclude green eyes, pale belly, and dark grey/brown hands and feet.
        if .065 < hue < .19 and saturation > .27 and value > .28:
            weight = min(1, (saturation - .27) / .13) * min(1, (value - .28) / .12)
            pr, pg, pb = colorsys.hsv_to_rgb(.935, min(.52, saturation * .66), value)
            red, green, blue = [round(a * (1 - weight) + b * 255 * weight) for a, b in [(red, pr), (green, pg), (blue, pb)]]
        result.append((red, green, blue, alpha))
    pixels.putdata(result)
    stream = BytesIO(); pixels.save(stream, format='PNG')
    data = stream.getvalue()
    while len(binary) % 4:
        binary.append(0)
    doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
    binary.extend(data)
    doc['images'].append({'bufferView': len(doc['bufferViews']) - 1, 'mimeType': 'image/png', 'name': 'pink-skin-albedo'})
    doc['textures'].append({**texture, 'source': len(doc['images']) - 1})
    reference['index'] = len(doc['textures']) - 1
    recolored[texture_index] = reference['index']
doc['buffers'][0]['byteLength'] = len(binary)
doc.setdefault('extras', {})['variant'] = 'LAP frog geometry, pink skin material only'
encoded = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
encoded += b' ' * (-len(encoded) % 4)
binary += b'\0' * (-len(binary) % 4)
output = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(encoded) + 8 + len(binary))
output += struct.pack('<I4s', len(encoded), b'JSON') + encoded
output += struct.pack('<I4s', len(binary), b'BIN\0') + binary
(root / 'public/models/pink.glb').write_bytes(output)
print('pink.glb: identical frog geometry, recolored skin; eyes/belly/hands retained')
