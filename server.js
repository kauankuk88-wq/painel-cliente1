const express = require('express');
const fs = require('fs');
const cors = require('cors');
const qrcode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const CARDAPIO_FILE = './cardapio.json';
const PEDIDOS_FILE = './pedidos.json';
const NOME_ESTAB_FILE = './nome.json';

if (!fs.existsSync(CARDAPIO_FILE)) fs.writeFileSync(CARDAPIO_FILE, JSON.stringify([]));
if (!fs.existsSync(PEDIDOS_FILE)) fs.writeFileSync(PEDIDOS_FILE, JSON.stringify([]));
if (!fs.existsSync(NOME_ESTAB_FILE)) fs.writeFileSync(NOME_ESTAB_FILE, JSON.stringify({ nome: "Meu Estabelecimento" }));

const client = new Client({
  authStrategy: new LocalAuth({ clientId: 'cliente1' }),
  puppeteer: { headless: true }
});

let qrCodeData = '';
client.on('qr', qr => qrCodeData = qr);
client.on('ready', () => console.log('WhatsApp conectado!'));
client.initialize();

app.get('/qrcode', async (req, res) => {
  try {
    const qr = await qrcode.toDataURL(qrCodeData || '');
    res.send({ qr });
  } catch (e) { res.status(500).send({ error: 'Erro gerando QR Code' }); }
});

app.get('/cardapio', (req, res) => res.send(JSON.parse(fs.readFileSync(CARDAPIO_FILE))));
app.post('/cardapio', (req, res) => { fs.writeFileSync(CARDAPIO_FILE, JSON.stringify(req.body)); res.send({ ok: true }); });

app.get('/nome', (req, res) => res.send(JSON.parse(fs.readFileSync(NOME_ESTAB_FILE))));
app.post('/nome', (req, res) => { fs.writeFileSync(NOME_ESTAB_FILE, JSON.stringify(req.body)); res.send({ ok: true }); });

app.get('/pedidos', (req, res) => res.send(JSON.parse(fs.readFileSync(PEDIDOS_FILE))));

app.listen(3001, () => console.log('Painel Cliente rodando em http://localhost:3001'));
