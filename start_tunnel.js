const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, 'src', 'services', 'tunnel_config.js');

console.log('Starting Serveo SSH tunnel to 127.0.0.1:5000...');
const ssh = spawn('ssh', [
  '-o', 'StrictHostKeyChecking=no',
  '-R', '80:127.0.0.1:5000',
  'serveo.net'
]);

ssh.stdout.on('data', (data) => {
  const output = data.toString();
  console.log(output.trim());

  // Look for: Forwarding HTTP traffic from https://xxxx.serveousercontent.com
  const match = output.match(/https:\/\/[a-z0-9-]+\.serveousercontent\.com/i);
  if (match) {
    const url = match[0];
    console.log(`\n🎉 Tunnel Established! URL: ${url}`);
    
    // Write tunnel URL to config file for frontend
    fs.writeFileSync(configPath, `export const tunnelUrl = '${url}';\n`);
    console.log('Wrote tunnel URL to', configPath);
  }
});

ssh.stderr.on('data', (data) => {
  console.error('Stderr:', data.toString().trim());
});

ssh.on('close', (code) => {
  console.log(`Tunnel closed with code ${code}`);
  try {
    fs.writeFileSync(configPath, `export const tunnelUrl = '';\n`);
  } catch (err) {}
});

process.on('SIGINT', () => {
  ssh.kill();
  process.exit();
});
