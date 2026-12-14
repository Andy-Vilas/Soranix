// Coverage of Soranix for Android's tests, as a table (Markdown): the JavaScript (Node's own
// coverage of mobile/web, from `node --test --experimental-test-coverage`) and the Java (JaCoCo's
// report of the unit tests). In GitHub Actions also a one-line note on the run's checks.
//   node coverage-report.js <node test output> <jacoco report.xml>
const fs = require('fs');
const [jsOut, javaXml] = process.argv.slice(2);
const pct = (covered, missed) => (covered + missed ? (100 * covered / (covered + missed)).toFixed(1) : '-');
const out = [];

// ---- JavaScript: "# android.js | 97.17 | 86.29 | 86.67 | ..." rows, then "# all files | ..."
let jsAll = null;
const jsRows = [];
for (const line of (jsOut && fs.existsSync(jsOut) ? fs.readFileSync(jsOut, 'utf8') : '').split('\n')) {
  const m = /^#\s+(\S.*?)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|/.exec(line);
  if (!m) continue;
  if (m[1] === 'all files') jsAll = Number(m[2]);
  else jsRows.push([m[1], m[2], m[3], m[4]]);
}
if (jsRows.length) {
  out.push('### JavaScript (mobile/web)', '', '| file | lines % | branches % | functions % |', '|---|--:|--:|--:|');
  for (const r of jsRows) out.push(`| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} |`);
  out.push(`| **all** | **${jsAll}** | | |`, '');
}

// ---- Java: JaCoCo's counters, per source file and for the whole report
let javaAll = null;
if (javaXml && fs.existsSync(javaXml)) {
  const xml = fs.readFileSync(javaXml, 'utf8');
  const counter = (block, type) => { const m = new RegExp(`<counter type="${type}" missed="(\\d+)" covered="(\\d+)"/>`).exec(block); return m ? [Number(m[2]), Number(m[1])] : [0, 0]; };
  const files = [...xml.matchAll(/<sourcefile name="([^"]+)">([\s\S]*?)<\/sourcefile>/g)].map(m => [m[1], counter(m[2], 'LINE'), counter(m[2], 'BRANCH'), counter(m[2], 'METHOD')]);
  // (the report's own counters come last, after its packages)
  const tail = xml.slice(xml.lastIndexOf('</package>'));
  const [c, mi] = counter(tail, 'LINE');
  javaAll = Number(pct(c, mi));
  out.push('### Java (mobile/android, unit tests)', '', '| file | lines % | branches % | methods % |', '|---|--:|--:|--:|');
  for (const [name, l, b, f] of files.sort((a, b) => a[0].localeCompare(b[0]))) out.push(`| ${name} | ${pct(...l)} | ${pct(...b)} | ${pct(...f)} |`);
  out.push(`| **all** | **${javaAll}** | | |`, '',
    '_The Java parts that need Android itself (the web views, the playback service, the plugin) are tested on a device, not here._', '');
}

const line = `Coverage: JavaScript ${jsAll ?? '-'}% of lines, Java ${javaAll ?? '-'}% of lines`;
out.unshift(`## ${line}`, '');
console.log(out.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.join('\n') + '\n');
if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Android test coverage::${line}`);
