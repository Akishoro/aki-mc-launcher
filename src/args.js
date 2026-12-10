const HELP = `Minecraft Launcher (CLI)

Usage:
  node index.js [options]

Options:
  -v, --version <version>   Minecraft version, skips the interactive menu
  -u, --username <name>     Offline player name (default: Player)
      --lang <code>         Interface language: ru | en (default: ru)
      --dry-run             Check everything and print the launch plan,
                            but do not start Minecraft
  -h, --help                Show this help

Examples:
  npm start
  npm start -- --version 1.20.4 --username Steve
  node index.js --dry-run --version 1.20.4 --lang en
`;

function parseArgs(argv) {
    const args = { help: false, dryRun: false };

    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];

        switch (arg) {
            case '-h':
            case '--help':
                args.help = true;
                break;
            case '--dry-run':
                args.dryRun = true;
                break;
            case '-v':
            case '--version':
                args.version = argv[index + 1];
                index += 1;
                if (!args.version || args.version.startsWith('-')) {
                    throw new Error(`Option ${arg} requires a value`);
                }
                break;
            case '-u':
            case '--username':
                args.username = argv[index + 1];
                index += 1;
                if (!args.username || args.username.startsWith('-')) {
                    throw new Error(`Option ${arg} requires a value`);
                }
                break;
            case '--lang':
                args.lang = argv[index + 1];
                index += 1;
                if (!args.lang || args.lang.startsWith('-')) {
                    throw new Error('Option --lang requires a value');
                }
                break;
            default:
                throw new Error(`Unknown option: ${arg}`);
        }
    }

    return args;
}

module.exports = { parseArgs, HELP };
