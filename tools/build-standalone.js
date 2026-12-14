// Builds jovian-events-standalone.html: the whole app in one file (no server needed).
// Usage: node tools/build-standalone.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');

let html = read('index.html');
html = html
  .replace(/<link rel="manifest"[^>]*>\s*/, '')
  .replace(/<link rel="icon"[^>]*>\s*/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\s*/, '')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '\n</style>')
  .replace('<script src="vendor/astronomy.browser.min.js"></script>', () => '<script>\n' + safe(read('vendor/astronomy.browser.min.js')) + '\n</script>')
  .replace('<script src="engine.js"></script>', () => '<script>\n' + safe(read('engine.js')) + '\n</script>')
  .replace('<script src="app.js"></script>', () => '<script>\n' + safe(read('app.js')) + '\n</script>');
const out = path.join(root, 'jovian-events-standalone.html');
fs.writeFileSync(out, html);
console.log('wrote', out, (html.length / 1024).toFixed(0) + ' KB');
