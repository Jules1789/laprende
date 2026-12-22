export function makeImage(width, height, rgb) {
  const image = { data: new Uint8ClampedArray(width * height * 4), width, height };
  fillRect(image, 0, 0, width, height, rgb);
  return image;
}

export function fillRect(image, x, y, w, h, [r, g, b]) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) image.data.set([r, g, b, 255], (py * image.width + px) * 4);
  }
}
