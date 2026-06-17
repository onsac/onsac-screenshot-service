const express = require('express');
const puppeteer = require('puppeteer');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json({ limit: '5mb' }));

const PORT = process.env.PORT || 3000;

const R2 = new S3Client({
  region: 'auto',
  endpoint: 'https://a89c1bbf1f6717d9bd4a392662c50617.r2.cloudflarestorage.com',
  credentials: {
    accessKeyId: '58ed43edc067c8ce47289043428789078',
    secretAccessKey: '3fee260289e4eb2bc7ef8084049ea219aa0ab6406dcf99296ab348f4844600be',
  },
});

const BUCKET = 'onsac-slides';
const PUBLIC_URL = 'https://pub-1d814e47226d43549884bf2479243484.r2.dev';

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.post('/screenshot', async (req, res) => {
  const { html, width = 1080, height = 1350 } = req.body;
  if (!html) return res.status(400).json({ error: 'html is required' });

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-first-run',
        '--no-zygote',
        '--single-process',
      ],
    });

    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 20000 });
    const buffer = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width, height } });
    await browser.close();
    browser = null;

    const filename = `slides/${uuidv4()}.png`;
    await R2.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: filename,
      Body: buffer,
      ContentType: 'image/png',
    }));

    res.json({ url: `${PUBLIC_URL}/${filename}` });
  } catch (err) {
    if (browser) await browser.close().catch(() => {});
    console.error('Erro:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`Screenshot service rodando na porta ${PORT}`));
