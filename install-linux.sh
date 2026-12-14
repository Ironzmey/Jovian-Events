#!/usr/bin/env bash
# Installs Jovian Events as a desktop application on Linux (no root needed).
# Creates an entry in your application menu (and on the Desktop if you have one).
# Usage:  ./install-linux.sh          install or update
#         ./install-linux.sh remove   uninstall
set -e

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
DEST="$DATA/jovian-events"
APPS="$DATA/applications"
DESKTOP_FILE="$APPS/jovian-events.desktop"

if [ "${1:-}" = "remove" ]; then
  rm -rf "$DEST" "$DESKTOP_FILE"
  rm -f "$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")/jovian-events.desktop" 2>/dev/null || true
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS" >/dev/null 2>&1 || true
  echo "Jovian Events removed."
  exit 0
fi

for f in index.html style.css app.js engine.js manifest.webmanifest sw.js vendor icons; do
  [ -e "$SRC/$f" ] || { echo "Missing $f next to this script. Run it from the unpacked folder." >&2; exit 1; }
done

mkdir -p "$DEST" "$APPS"
rm -rf "$DEST/vendor" "$DEST/icons"
cp -r "$SRC/index.html" "$SRC/style.css" "$SRC/app.js" "$SRC/engine.js" "$SRC/manifest.webmanifest" "$SRC/sw.js" "$SRC/vendor" "$SRC/icons" "$DEST/"

# Launcher: opens the app in its own window using a Chromium-family browser,
# or in your default browser if none is installed.
cat > "$DEST/launch.sh" <<EOF
#!/usr/bin/env bash
URL="file://$DEST/index.html"
for b in google-chrome google-chrome-stable chromium chromium-browser brave-browser microsoft-edge vivaldi; do
  if command -v "\$b" >/dev/null 2>&1; then exec "\$b" --app="\$URL" --class=JovianEvents; fi
done
exec xdg-open "\$URL"
EOF
chmod +x "$DEST/launch.sh"

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Jovian Events
GenericName=Jupiter moon events
Comment=Shadow transits, transits, occultations and eclipses of Jupiter's moons
Exec=$DEST/launch.sh
Icon=$DEST/icons/icon-512.png
Terminal=false
Categories=Education;Science;Astronomy;
StartupWMClass=JovianEvents
EOF
chmod +x "$DESKTOP_FILE"

# Optional copy on the Desktop
DESK="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
if [ -d "$DESK" ]; then
  cp "$DESKTOP_FILE" "$DESK/jovian-events.desktop"
  chmod +x "$DESK/jovian-events.desktop"
  command -v gio >/dev/null 2>&1 && gio set "$DESK/jovian-events.desktop" metadata::trusted true >/dev/null 2>&1 || true
fi
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS" >/dev/null 2>&1 || true

echo "Installed to $DEST"
echo "Look for 'Jovian Events' in your application menu"
[ -d "$DESK" ] && echo "(a launcher was also placed on your Desktop; if it shows a padlock, right-click it and choose 'Allow Launching')"
exit 0
