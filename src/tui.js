const term = require('terminal-kit').terminal;

function renderHeader() {
    term.clear();
    term.cyan(`
     █████╗ ██╗  ██╗██╗
    ██╔══██╗██║ ██╔╝██║
    ███████║█████╔╝ ██║
    ██╔══██║██╔═██╗ ██║
    ██║  ██║██║  ██╗██║
    ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝
    `);
    term.green('=== Minecraft Launcher ===\n\n');
}

function renderProgressBar(label, current, total) {
    const width = 25;
    const percent = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const filled = Math.round((width * percent) / 100);
    const bar = '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled));
    process.stdout.write(`\r${label} [${bar}] ${percent}%   `);
}

/**
 * Resolves to `null` when the user cancels with ESC.
 */
function selectMenu(items) {
    return new Promise((resolve) => {
        term.singleColumnMenu(items, {
            style: term.white,
            selectedStyle: term.black.bgCyan,
            cancelable: true
        }, (error, response) => {
            if (error || !response || response.canceled) {
                resolve(null);
                return;
            }
            resolve(response);
        });
    });
}

/**
 * Resolves to `null` when the user cancels with ESC.
 */
function askInput(promptText) {
    return new Promise((resolve) => {
        term.cyan(promptText);
        term.inputField({ cancelable: true }, (error, input) => {
            term('\n');
            resolve(error || input === undefined ? null : input);
        });
    });
}

module.exports = { term, renderHeader, renderProgressBar, selectMenu, askInput };
