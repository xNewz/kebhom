#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_DIR="$SCRIPT_DIR/build"
APP_BUNDLE="$BUILD_DIR/Kebhom.app"
CONTENTS_DIR="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

echo "1/4 เตรียมโครงสร้าง Kebhom.app..."
rm -rf "$APP_BUNDLE" "$BUILD_DIR/AppIcon.iconset" "$BUILD_DIR/icon_1024.png"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"

echo "2/4 สร้างไอคอน AppIcon.icns..."
ICON_GEN_BIN="$BUILD_DIR/.generate_icon"
swiftc \
  -O \
  -o "$ICON_GEN_BIN" \
  "$SCRIPT_DIR/scripts/generate_icon.swift" \
  -framework AppKit \
  -framework CoreGraphics
"$ICON_GEN_BIN" "$RESOURCES_DIR/AppIcon.icns"
rm -f "$ICON_GEN_BIN"

echo "3/4 คอมไพล์ไบนารี Swift (WKWebView + AppKit + Widgets)..."
swiftc \
  -O \
  -o "$MACOS_DIR/Kebhom" \
  "$SCRIPT_DIR/Sources/main.swift" \
  "$SCRIPT_DIR/Sources/Widget.swift" \
  -framework AppKit \
  -framework QuartzCore \
  -framework WebKit \
  -framework Security

cp "$SCRIPT_DIR/Resources/Info.plist" "$CONTENTS_DIR/Info.plist"
printf 'APPL????' > "$CONTENTS_DIR/PkgInfo"

echo "4/4 ลงนาม Ad-hoc สำหรับ macOS..."
codesign --force --deep --sign - "$APP_BUNDLE"

echo "เสร็จสมบูรณ์: $APP_BUNDLE"
