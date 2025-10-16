const express = require('express');
const SMB2 = require('smb2');

const app = express();
const PORT = process.env.PORT || 3000;

// SMB configuration from environment variables
const SMB_SHARE = process.env.SMB_SHARE || '\\\\server\\share';
const SMB_DOMAIN = process.env.SMB_DOMAIN || 'WORKGROUP';
const SMB_USERNAME = process.env.SMB_USERNAME || 'guest';
const SMB_PASSWORD = process.env.SMB_PASSWORD || '';
const SMB_PATH = process.env.SMB_PATH || '/pcaps'; // folder inside the share

// Create SMB2 client
console.log('Initializing SMB2 client with config:');
console.log('  Share:', SMB_SHARE);
console.log('  Domain:', SMB_DOMAIN);
console.log('  Username:', SMB_USERNAME);
console.log('  Path:', SMB_PATH);

const smb2Client = new SMB2({
  share: SMB_SHARE,
  domain: SMB_DOMAIN,
  username: SMB_USERNAME,
  password: SMB_PASSWORD,
  autoCloseTimeout: 10000,
});

// Test connection on startup
setTimeout(() => {
  console.log('Testing SMB connection...');
  smb2Client.readdir(SMB_PATH, (err, files) => {
    if (err) {
      console.error('SMB connection test FAILED:', err.message);
      console.error('Error code:', err.code);
      console.error('Full error:', err);
    } else {
      console.log('SMB connection test SUCCESS');
      console.log(`Found ${files.length} files in ${SMB_PATH}`);
      files.forEach(f => console.log('  -', f));
    }
  });
}, 2000);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'pcap-service' });
});

// Serve pcap files from SMB share
app.get('/pcaps/:filename', async (req, res) => {
  const { filename } = req.params;
  
  // Basic security: prevent directory traversal
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return res.status(400).json({ error: 'Invalid filename' });
  }

  const remotePath = `${SMB_PATH}/${filename}`.replace(/\\/g, '/');

  console.log(`[${new Date().toISOString()}] Fetching: ${remotePath}`);

  try {
    // Read file from SMB share
    const fileBuffer = await new Promise((resolve, reject) => {
      smb2Client.readFile(remotePath, (err, data) => {
        if (err) return reject(err);
        resolve(data);
      });
    });

    // Set appropriate headers
    res.setHeader('Content-Type', 'application/vnd.tcpdump.pcap');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(fileBuffer);

    console.log(`[${new Date().toISOString()}] Successfully served: ${filename} (${fileBuffer.length} bytes)`);
  } catch (error) {
    console.error(`[${new Date().toISOString()}] Error fetching ${filename}:`, error.message);
    console.error('Error code:', error.code);
    console.error('Full error:', error);
    
    if (error.code === 'STATUS_OBJECT_NAME_NOT_FOUND' || error.code === 'ENOENT') {
      return res.status(404).json({ error: 'File not found' });
    }
    
    res.status(500).json({ error: 'Failed to retrieve file from SMB share', details: error.message, code: error.code });
  }
});

// List files endpoint (optional, for debugging)
app.get('/pcaps', async (req, res) => {
  try {
    const files = await new Promise((resolve, reject) => {
      smb2Client.readdir(SMB_PATH, (err, files) => {
        if (err) return reject(err);
        resolve(files);
      });
    });

    const pcapFiles = files
      .filter(f => /\.(pcap|pcapng)$/i.test(f))
      .map(f => ({ name: f, url: `/pcaps/${f}` }));

    res.json({ files: pcapFiles });
  } catch (error) {
    console.error('Error listing files:', error.message);
    res.status(500).json({ error: 'Failed to list files', details: error.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`PCAP service listening on port ${PORT}`);
  console.log(`SMB Share: ${SMB_SHARE}`);
  console.log(`SMB Path: ${SMB_PATH}`);
  console.log(`SMB User: ${SMB_USERNAME}`);
});
