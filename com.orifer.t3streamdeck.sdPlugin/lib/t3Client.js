const { execFile } = require('child_process');
const path = require('path');

const T3_CMD = process.env.T3_CMD_PATH || 't3.cmd';

function runT3(args, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    execFile(T3_CMD, args, { timeout: timeoutMs, windowsHide: true, shell: true }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr?.trim() || err.message));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (parseErr) {
        reject(new Error(`Invalid JSON from t3 ${args.join(' ')}: ${parseErr.message}`));
      }
    });
  });
}

async function fetchLimits() {
  return runT3(['usage', 'limits']);
}

async function fetchCost() {
  return runT3(['usage', 'cost']);
}

async function fetchThreads() {
  return runT3(['thread', 'list', '--json']);
}

function openT3App() {
  execFile(T3_CMD, ['app'], { windowsHide: true, shell: true }, () => {});
}

module.exports = {
  fetchLimits,
  fetchCost,
  fetchThreads,
  openT3App,
};
