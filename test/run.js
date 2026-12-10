// Runs the whole test suite in a single process. This is friendlier to
// sandboxed environments (the default runner spawns one child process per test
// file) and still uses the built-in node:test reporter.
const fs = require('node:fs');
const path = require('node:path');

const files = fs.readdirSync(__dirname)
    .filter((name) => name.endsWith('.test.js'))
    .sort();

for (const file of files) {
    require(path.join(__dirname, file));
}
