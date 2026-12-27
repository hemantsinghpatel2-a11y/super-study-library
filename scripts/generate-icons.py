"""Generate Android launcher & adaptive icons from existing 192px portal icons."""
import pathlib
import sys
from PIL import Image, ImageDraw

FLAVORS = {
    "admin": {
        "source": "icons/admin-192.png",
        "bg_hex": "#0F172A",
    },
    "student": {
        "source": "icons/student-192.png",
        "bg_hex": "#4F46E5",
    },
}

LEGACY_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

ADAPTIVE_FG_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}


def make_round(img: Image.Image) -> Image.Image:
    size = img.size[0]
    mask_hi = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask_hi).ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
    mask = mask_hi.resize((size, size), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def make_foreground(src: Image.Image, canvas_size: int) -> Image.Image:
    # Keep entire icon inside Android adaptive icon 66% safe zone
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    inner = int(canvas_size * 0.64)
    resized = src.resize((inner, inner), Image.LANCZOS)
    offset = (canvas_size - inner) // 2
    canvas.paste(resized, (offset, offset), resized)
    return canvas


def main() -> None:
    if len(sys.argv) != 2 or sys.argv[1] not in FLAVORS:
        print("Usage: python3 scripts/generate-icons.py <admin|student>", file=sys.stderr)
        sys.exit(1)

    flavor = sys.argv[1]
    cfg = FLAVORS[flavor]
    root = pathlib.Path.cwd()
    src_path = root / cfg["source"]
    res_dir = root / "android" / "app" / "src" / "main" / "res"

    if not src_path.exists():
        print(f"Missing icon source: {src_path}", file=sys.stderr)
        sys.exit(1)
    if not res_dir.exists():
        print(f"Missing Android res dir: {res_dir}", file=sys.stderr)
        sys.exit(1)

    src = Image.open(src_path).convert("RGBA")

    for density, sz in LEGACY_SIZES.items():
        d_dir = res_dir / density
        d_dir.mkdir(parents=True, exist_ok=True)
        sq = src.resize((sz, sz), Image.LANCZOS)
        sq.save(d_dir / "ic_launcher.png", "PNG", optimize=True)
        make_round(sq).save(d_dir / "ic_launcher_round.png", "PNG", optimize=True)

    for density, fg_sz in ADAPTIVE_FG_SIZES.items():
        d_dir = res_dir / density
        d_dir.mkdir(parents=True, exist_ok=True)
        make_foreground(src, fg_sz).save(
            d_dir / "ic_launcher_foreground.png", "PNG", optimize=True
        )

    values_dir = res_dir / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    bg_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'    <color name="ic_launcher_background">{cfg["bg_hex"]}</color>\n'
        "</resources>\n"
    )
    (values_dir / "ic_launcher_background.xml").write_text(bg_xml, encoding="utf-8")

    # Ensure adaptive icon XML references the color background & foreground
    anydpi_dir = res_dir / "mipmap-anydpi-v26"
    anydpi_dir.mkdir(parents=True, exist_ok=True)
    adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background"/>\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
        "</adaptive-icon>\n"
    )
    (anydpi_dir / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
    (anydpi_dir / "ic_launcher_round.xml").write_text(adaptive_xml, encoding="utf-8")

    print(f"Generated Android launcher & adaptive icons for {flavor} from {cfg['source']}.")


if __name__ == "__main__":
    main()
