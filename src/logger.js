const fs = require('fs');
const path = require('path');

function pad(value) {
    return String(value).padStart(2, '0');
}


function fileStamp(date = new Date()) {
    return [
        date.getFullYear(),
        pad(date.getMonth() + 1),
        pad(date.getDate())
    ].join('-') + '_' + [
        pad(date.getHours()),
        pad(date.getMinutes()),
        pad(date.getSeconds())
    ].join('-');
}

function timeStamp(date = new Date()) {
    return [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join(':');
}

function createLogger(logsDir, { now = () => new Date() } = {}) {
    fs.mkdirSync(logsDir, { recursive: true });

    const filePath = path.join(logsDir, `log-${fileStamp(now())}.txt`);
    let stream = null;
    let closed = false;

    function write(tag, message) {
        if (closed) return;
        const text = String(message === undefined || message === null ? '' : message).trim();
        const line = `[${timeStamp(now())}] [${tag}] ${text}\n`;
        if (!stream) stream = fs.createWriteStream(filePath, { flags: 'a' });
        stream.write(line);
    }

    function close() {
        if (closed) return Promise.resolve();
        closed = true;
        if (!stream) return Promise.resolve();
        const current = stream;
        stream = null;
        return new Promise((resolve) => current.end(resolve));
    }

    return { path: filePath, write, close };
}

module.exports = { createLogger, fileStamp, timeStamp };
