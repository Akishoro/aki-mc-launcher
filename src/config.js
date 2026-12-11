const path = require('path');


const ROOT = path.resolve(__dirname, '..');

const CONFIG = {
    defaultVersion: '1.20.4',
    defaultUsername: 'Player',
    defaultLang: 'ru',
    memory: {
        min: '2G',
        max: '4G'
    },
    paths: {
        root: path.join(ROOT, 'minecraft'),
        versions: path.join(ROOT, 'minecraft', 'versions'),
        runtime: path.join(ROOT, 'runtime'),
        logs: path.join(ROOT, 'logs'),
        locales: path.join(ROOT, 'locales')
    }
};

module.exports = { CONFIG, ROOT };
