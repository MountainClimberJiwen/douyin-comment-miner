from PIL import Image, ImageDraw, ImageFont
import os

sizes = [16, 48, 128]
os.makedirs("icons", exist_ok=True)

for size in sizes:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    
    # Douyin-style red circle background
    margin = size // 8
    d.rounded_rectangle([margin, margin, size-margin, size-margin], radius=size//6, fill="#ff0050")
    
    # Draw "抖" character in white
    font_size = int(size * 0.55)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", font_size)
    except:
        font = ImageFont.load_default()
    
    text = "抖"
    bbox = d.textbbox((0, 0), text, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    x = (size - text_w) // 2 - bbox[0]
    y = (size - text_h) // 2 - bbox[1]
    d.text((x, y), text, fill="white", font=font)
    
    # Small magnifier/mining icon overlay
    if size >= 48:
        overlay_r = size // 5
        overlay_x = size - overlay_r - size//10
        overlay_y = size - overlay_r - size//10
        d.ellipse([overlay_x-overlay_r, overlay_y-overlay_r, overlay_x+overlay_r, overlay_y+overlay_r], 
                  outline="#ffd700", width=max(1, size//16))
        d.line([(overlay_x, overlay_y), (overlay_x+overlay_r, overlay_y+overlay_r)], fill="#ffd700", width=max(1, size//16))
    
    img.save(f"icons/icon{size}.png")
    print(f"Created icon{size}.png")
