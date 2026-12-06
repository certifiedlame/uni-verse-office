// Bundles src/ into ONE self-contained HTML file (dist/Uni_Verse_Office.html)
// that runs straight from a USB stick by double-clicking - no server, no internet.
import * as esbuild from 'esbuild';
import fs from 'node:fs';

const watch = process.argv.includes('--watch');
// --web: the online (GitHub Pages) build, written to site/index.html (jukebox tracks included: they're cleared)
const web = process.argv.includes('--web');
const OUT = web ? 'site/index.html' : 'dist/Uni_Verse_Office.html';

const inline = {
  name: 'inline-html',
  setup(build) {
    build.onEnd((res) => {
      if (res.errors.length) return;
      const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\/script');
      // every audio file in assets/music is baked into the HTML, so the jukebox works offline from the USB stick
      const dir = 'assets/music', types = { mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav', opus: 'audio/ogg' };
      const tracks = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => types[f.split('.').pop().toLowerCase()]).sort().map((f) => ({
        name: f.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s*\([\d.:\s-]+\)/g, '').replace(/\s+/g, ' ').trim(),
        url: `data:${types[f.split('.').pop().toLowerCase()]};base64,${fs.readFileSync(`${dir}/${f}`).toString('base64')}`,
      })) : [];
      // portraits for the dialog box: assets/portraits/<id>.png
      const pdir = 'assets/portraits';
      const portraits = Object.fromEntries(fs.existsSync(pdir) ? fs.readdirSync(pdir).filter((f) => /\.png$/i.test(f)).map((f) => [f.replace(/\.png$/i, ''), `data:image/png;base64,${fs.readFileSync(`${pdir}/${f}`).toString('base64')}`]) : []);
      const music = `<script>window.__MUSIC = ${JSON.stringify(tracks)}; window.__PORTRAITS = ${JSON.stringify(portraits)}; window.__WEB = ${web};</script>`;
      const html = fs.readFileSync('src/index.html', 'utf8')
        .replace('<!--BUNDLE-->', () => `${music}\n<script>\n${js}\n</script>`)
        // studio branding for the title screen: {{brand:name}} -> assets/brand/name.png as a data URL
        .replace(/\{\{brand:(\w+)\}\}/g, (_, n) => `data:image/png;base64,${fs.readFileSync(`assets/brand/${n}.png`).toString('base64')}`);
      if (tracks.length) console.log(`[build] ${tracks.length} jukebox track(s) embedded`);
      fs.mkdirSync(OUT.split('/')[0], { recursive: true });
      fs.writeFileSync(OUT, html);
      console.log(`[build] ${OUT}  ${(html.length / 1024).toFixed(0)} KB  ${new Date().toLocaleTimeString()}`);
    });
  },
};

const opts = {
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: !watch,
  write: false,
  target: 'es2020',
  plugins: [inline],
  logLevel: 'warning',
};

if (watch) { const ctx = await esbuild.context(opts); await ctx.watch(); }
else await esbuild.build(opts);
