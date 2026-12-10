const fs = require('fs');
const path = require('path');
const { Transform, Readable } = require('stream');
const { pipeline } = require('stream/promises');
const AdmZip = require('adm-zip');

const DOWNLOAD_TIMEOUT_MS = 15 * 60_000;
const MAX_ATTEMPTS = 3;

function adoptiumUrl(javaVer) {
    return `https://api.adoptium.net/v3/binary/latest/${javaVer}/ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk`;
}

function describeError(error) {
    const cause = error && error.cause;
    const detail = cause && (cause.code || cause.message);
    return detail ? `${error.message} (${detail})` : String((error && error.message) || error);
}

function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Recursively looks for a Java launcher inside `dir`, preferring javaw.exe so
 * Minecraft starts without an extra console window.
 */
function findJavaExecutable(dir) {
    if (!fs.existsSync(dir)) return null;

    const stack = [dir];
    let fallback = null;

    while (stack.length > 0) {
        const current = stack.pop();
        let entries;
        try {
            entries = fs.readdirSync(current, { withFileTypes: true });
        } catch {
            continue;
        }

        for (const entry of entries) {
            const fullPath = path.join(current, entry.name);
            if (entry.isDirectory()) {
                stack.push(fullPath);
            } else if (entry.name.toLowerCase() === 'javaw.exe') {
                return fullPath;
            } else if (entry.name.toLowerCase() === 'java.exe' && !fallback) {
                fallback = fullPath;
            }
        }
    }

    return fallback;
}

async function downloadFile(url, destination, onProgress) {
    // The abort timer covers the whole transfer (headers + body). Passing a
    // short timeout to fetch() alone would abort large downloads mid-stream.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Download timed out')), DOWNLOAD_TIMEOUT_MS);

    try {
        const response = await fetch(url, {
            headers: { 'user-agent': 'mc-launcher' },
            signal: controller.signal
        });

        if (!response.ok || !response.body) {
            throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
        }

        const totalBytes = Number(response.headers.get('content-length')) || 0;
        let downloadedBytes = 0;

        const counter = new Transform({
            transform(chunk, _encoding, callback) {
                downloadedBytes += chunk.length;
                if (onProgress) onProgress(downloadedBytes, totalBytes);
                callback(null, chunk);
            }
        });

        await pipeline(
            Readable.fromWeb(response.body),
            counter,
            fs.createWriteStream(destination),
            { signal: controller.signal }
        );

        if (totalBytes > 0 && downloadedBytes !== totalBytes) {
            throw new Error(`Incomplete download: ${downloadedBytes} of ${totalBytes} bytes`);
        }

        return downloadedBytes;
    } finally {
        clearTimeout(timer);
    }
}

async function downloadWithRetries(javaVer, destination, { log, onProgress, attempts = MAX_ATTEMPTS, wait = delay }) {
    let lastError;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
        try {
            await downloadFile(adoptiumUrl(javaVer), destination, onProgress);
            return;
        } catch (error) {
            lastError = error;
            fs.rmSync(destination, { force: true });
            log.write('WARN', `Java ${javaVer} download attempt ${attempt}/${attempts} failed: ${describeError(error)}`);
            if (attempt < attempts) await wait(1000 * attempt);
        }
    }

    throw new Error(`Could not download Java ${javaVer} after ${attempts} attempts: ${describeError(lastError)}`);
}

/**
 * Returns a path to javaw.exe for the requested Java major version, downloading
 * a portable Adoptium JRE into runtime/java-<ver> on first use.
 */
async function ensureJava(javaVer, { runtimeDir, t, log, onProgress, downloadOptions = {} }) {
    const installDir = path.join(runtimeDir, `java-${javaVer}`);

    console.log(t('checkingJava', { ver: javaVer }));
    const existing = findJavaExecutable(installDir);
    if (existing) {
        console.log(t('javaReady', { ver: javaVer }));
        log.write('INFO', `Using existing Java ${javaVer}: ${existing}`);
        return existing;
    }

    console.log(t('downloadingJava', { ver: javaVer }));
    log.write('INFO', `Java ${javaVer} not found, downloading from Adoptium`);

    fs.mkdirSync(runtimeDir, { recursive: true });
    const zipPath = path.join(runtimeDir, `temp-java-${javaVer}.zip`);
    const unpackDir = `${installDir}.incomplete`;

    try {
        await downloadWithRetries(javaVer, zipPath, { log, onProgress, ...downloadOptions });

        console.log(t('extractingJava'));
        fs.rmSync(unpackDir, { recursive: true, force: true });
        fs.mkdirSync(unpackDir, { recursive: true });
        new AdmZip(zipPath).extractAllTo(unpackDir, true);

        if (!findJavaExecutable(unpackDir)) {
            throw new Error('Downloaded Java archive does not contain javaw.exe');
        }

        // Swap in the new installation only after a successful extraction, so a
        // broken download can never leave a half-installed runtime behind.
        fs.rmSync(installDir, { recursive: true, force: true });
        fs.renameSync(unpackDir, installDir);

        const javaPath = findJavaExecutable(installDir);
        if (!javaPath) throw new Error('Java runtime was installed but javaw.exe was not found');

        console.log(t('javaReady', { ver: javaVer }));
        log.write('INFO', `Java ${javaVer} installed: ${javaPath}`);
        return javaPath;
    } catch (error) {
        log.write('ERROR', `Java ${javaVer} setup failed: ${describeError(error)}`);
        throw error;
    } finally {
        fs.rmSync(zipPath, { force: true });
        fs.rmSync(unpackDir, { recursive: true, force: true });
    }
}

module.exports = {
    adoptiumUrl,
    findJavaExecutable,
    ensureJava,
    downloadFile,
    downloadWithRetries,
    MAX_ATTEMPTS
};
