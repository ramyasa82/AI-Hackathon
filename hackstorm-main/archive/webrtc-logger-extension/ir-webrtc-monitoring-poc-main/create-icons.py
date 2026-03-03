#!/usr/bin/env python3
"""Create simple PNG icons for the Chrome extension."""

import base64
import zlib
import struct

def create_png_icon(size, filename):
    """Create a minimal valid PNG icon with blue background and white pattern."""
    # Blue color (#4285f4)
    blue = (66, 133, 244)
    white = (255, 255, 255)

    # Create RGBA image data
    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            # Create a simple network icon pattern
            center_x, center_y = size // 2, size // 2
            dist = ((x - center_x)**2 + (y - center_y)**2)**0.5

            # Draw a simple pattern: white circle on blue background
            if dist < size * 0.35:
                # Inner circle - white
                row.extend(white)
            elif dist < size * 0.4:
                # Border - blue
                row.extend(blue)
            else:
                # Background - blue
                row.extend(blue)
        pixels.append(row)

    # Convert to PNG format
    def write_png(data, filename):
        """Write PNG file."""
        height = len(data)
        width = len(data[0]) // 4

        # PNG signature
        png = b'\x89PNG\r\n\x1a\n'

        # IHDR chunk
        ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
        ihdr_crc = zlib.crc32(b'IHDR' + ihdr_data) & 0xffffffff
        png += struct.pack('>I', 13) + b'IHDR' + ihdr_data + struct.pack('>I', ihdr_crc)

        # IDAT chunk - image data
        scanlines = []
        for row in data:
            scanlines.append(b'\x00' + bytes(row))  # No filter
        img_data = b''.join(scanlines)
        compressed = zlib.compress(img_data)
        idat_crc = zlib.crc32(b'IDAT' + compressed) & 0xffffffff
        png += struct.pack('>I', len(compressed)) + b'IDAT' + compressed + struct.pack('>I', idat_crc)

        # IEND chunk
        iend_crc = zlib.crc32(b'IEND') & 0xffffffff
        png += struct.pack('>I', 0) + b'IEND' + struct.pack('>I', iend_crc)

        with open(filename, 'wb') as f:
            f.write(png)

    write_png(pixels, filename)

if __name__ == '__main__':
    import os
    os.makedirs('icons', exist_ok=True)

    for size in [16, 48, 128]:
        create_png_icon(size, f'icons/icon{size}.png')
        print(f'Created icon: icons/icon{size}.png')
