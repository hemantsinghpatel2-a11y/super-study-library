import fs from 'node:fs';
import path from 'node:path';

const flavor = process.argv[2];
const FLAVORS = {
  admin: {
    entryHtml: 'admin.html',
    manifest: 'manifest-admin.json',
    capConfig: 'capacitor.admin.json',
    label: 'SSL Admin'
  },
  student: {
    entryHtml: 'student.html',
    manifest: 'manifest-student.json',
    capConfig: 'capacitor.student.json',
    label: 'SSL Student'
  }
};

if (!FLAVORS[flavor]) {
  console.error(`Invalid flavor "${flavor}". Use "admin" or "student".`);
  process.exit(1);
}

const cfg = FLAVORS[flavor];
const root = process.cwd();
const wwwDir = path.join(root, 'www');

// Ensure source files exist
for (const req of [cfg.entryHtml, cfg.manifest, cfg.capConfig, 'icons']) {
  if (!fs.existsSync(path.join(root, req))) {
    console.error(`Missing required path: ${req}`);
    process.exit(1);
  }
}

// Recreate clean www/ staging directory
fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

// Copy entry HTML as www/index.html
fs.copyFileSync(path.join(root, cfg.entryHtml), path.join(wwwDir, 'index.html'));
// Copy flavor manifest and icons directory
fs.copyFileSync(path.join(root, cfg.manifest), path.join(wwwDir, cfg.manifest));
fs.cpSync(path.join(root, 'icons'), path.join(wwwDir, 'icons'), { recursive: true });

// Copy flavor Capacitor config to capacitor.config.json
fs.copyFileSync(path.join(root, cfg.capConfig), path.join(root, 'capacitor.config.json'));

console.log(`Prepared www/ and capacitor.config.json for ${cfg.label} (${cfg.entryHtml} -> www/index.html).`);
