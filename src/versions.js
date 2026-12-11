const fs = require('fs');
const path = require('path');


function parseMcVersion(version) {
    const match = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(version).trim());
    if (!match) return null;
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: match[3] ? Number(match[3]) : 0
    };
}

function getRequiredJavaVersion(mcVersion) {
    const parsed = parseMcVersion(mcVersion);
    if (!parsed) {
        const snapshot = /^(\d{2})w\d{2}[a-z]$/i.exec(String(mcVersion).trim());
        if (snapshot) return Number(snapshot[1]) >= 24 ? 21 : 17;
        return 17;
    }

    
    if (parsed.major >= 26) return 21;
    if (parsed.major > 1) return 21;

    if (parsed.minor < 17) return 8;
    if (parsed.minor === 20 && parsed.patch >= 5) return 21;
    if (parsed.minor >= 21) return 21;
    return 17;
}

function getInstalledVersions(versionsDir) {
    if (!fs.existsSync(versionsDir)) return [];

    return fs.readdirSync(versionsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

module.exports = { parseMcVersion, getRequiredJavaVersion, getInstalledVersions };
