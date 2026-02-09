const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const CLIENTE_PATH = __dirname;
const CARDAPIO_FILE = path.join(CLIENTE_PATH, 'cardapio.json');

// Lê cardápio
function carregarCardapio() {
    if (!fs.existsSync(CARDAPIO_FILE)) return {};
    return JSON.parse(fs.readFileSync(CARDAPIO_FILE));
}

// Calcula total do pedido
function calcularTotal(pedido, precos) {
    return pedido.reduce((total, item) => {
        const chave = item.nome.toLowerCase().trim();
        const preco = precos[chave] || 0;
        return total + (preco * item.quantidade);
    }, 0);
}

// Parseia texto para pedido
function parseItem(texto) {
    const match = texto.match(/^(\d+)\s*x?\s*(.+)/);
    if (match) return { nome: match[2].trim(), quantidade: parseInt(match[1]) };
    if (texto.length>0) return { nome: texto, quantidade: 1 };
    return null;
}

// Inicializa bot
const client = new Client({
    authStrategy: new LocalAuth({ clientId: 'client-'+path.basename(CLIENTE_PATH) }),
    puppeteer: { headless: true, args:['--no-sandbox','--disable-setuid-sandbox'] }
});

const clientes = {};

client.on('qr', qr => qrcode.generate(qr, {small:true}));
client.on('ready', ()=>console.log('BOT READY ✅'));

client.on('message', async msg => {
    if (msg.from.includes('@g.us')) return; // Ignora grupos

    const id = msg.from;
    const texto = msg.body.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();

    if(!clientes[id]) clientes[id]={ etapa:0, pedido:[], endereco:'', pagamento:'', troco:'' };
    const user = clientes[id];

    const cardapio = carregarCardapio();

    try {
        switch(user.etapa) {

            case 0: // SAUDAÇÃO
                if(/^(oi|ola|olá|boa tarde|bom dia|boa noite)/.test(texto)){
                    await msg.reply("Olá! 😄 Prazer em te atender!");
                } else {
                    await msg.reply("Olá! 😄 Prazer em te atender!");
                }
                user.etapa=1;
                await msg.reply("Deseja ver o cardápio ou já quer pedir?");
                break;

            case 1: // PEDIDOS
                if(texto.includes('cardapio') || texto.includes('menu') || texto.includes('ver')){
                    let cardTexto="📜 Cardápio:\n";
                    for(let item in cardapio){
                        cardTexto+=`${item} — R$${cardapio[item]}\n`;
                    }
                    await msg.reply(cardTexto);
                    return;
                }

                if(texto.includes('finalizar')){
                    if(user.pedido.length===0) return msg.reply("Você ainda não adicionou itens 😅");
                    user.etapa=2;
                    const total = calcularTotal(user.pedido, cardapio);
                    await msg.reply(`Perfeito! Seu pedido:\n${user.pedido.map(i=>`${i.quantidade}x ${i.nome}`).join(', ')}\n💰 Total: R$${total}\nVai ser RETIRADA ou ENTREGA?`);
                    return;
                }

                const itemParseado=parseItem(texto);
                if(!itemParseado) return msg.reply("Não consegui identificar o item 😅 Ex: '2 X-Salada'");
                user.pedido.push(itemParseado);
                await msg.reply(`Anotado 👍 Você adicionou ${itemParseado.quantidade}x ${itemParseado.nome}.\nDigite 'finalizar' quando terminar de adicionar itens.`);
                break;

            case 2: // ENTREGA/RETIRADA
                if(texto.includes('retirada')){
                    user.endereco='RETIRADA';
                    user.etapa=4;
                    const totalRetirada = calcularTotal(user.pedido, cardapio);
                    await msg.reply(`Beleza 👍\n💰 Total: R$${totalRetirada}\nForma de pagamento? PIX, Cartão ou Dinheiro`);
                    return;
                }
                if(texto.includes('entrega')){
                    user.etapa=3;
                    await msg.reply("Pode me enviar o endereço completo? 📍");
                    return;
                }
                await msg.reply("Não entendi 😅 Vai ser RETIRADA ou ENTREGA?");
                break;

            case 3: // ENDEREÇO
                user.endereco=msg.body;
                user.etapa=4;
                const totalEntrega=calcularTotal(user.pedido, cardapio);
                await msg.reply(`Perfeito 👍\n💰 Total: R$${totalEntrega}\nForma de pagamento? PIX, Cartão ou Dinheiro`);
                break;

            case 4: // PAGAMENTO
                if(texto.includes('pix')){
                    user.pagamento='PIX';
                    user.etapa=6;
                    await msg.reply(`💳 Pague via PIX: chave do cliente\nApós o pagamento, envie o comprovante.`);
                    return;
                }
                if(texto.includes('cartao')){
                    user.pagamento='Cartão';
                    await finalizarPedido(msg, user, id);
                    return;
                }
                if(texto.includes('dinheiro')){
                    user.pagamento='Dinheiro';
                    user.etapa=5;
                    await msg.reply("Precisa de troco? Se sim, para quanto?");
                    return;
                }
                await msg.reply("Método de pagamento não reconhecido 😅, use PIX, Cartão ou Dinheiro");
                break;

            case 5: // TROCO
                user.troco=msg.body;
                await finalizarPedido(msg, user, id);
                break;

            case 6: // COMPROVANTE PIX
                if(msg.hasMedia){
                    const media = await msg.downloadMedia();
                    await axios.post('http://localhost:3000/pedidos',{ // envia para painel
                        id: Date.now(),
                        cliente: path.basename(CLIENTE_PATH),
                        pedido: user.pedido.map(i=>`${i.quantidade}x ${i.nome}`).join(', '),
                        endereco: user.endereco,
                        pagamento: 'PIX',
                        troco: user.troco || '',
                        total: calcularTotal(user.pedido, cardapio),
                        comprovante: media,
                        hora: new Date().toLocaleTimeString()
                    });
                    await msg.reply("✅ Comprovante recebido! Pedido confirmado 👨‍🍳🔥");
                    delete clientes[id];
                } else {
                    await msg.reply("Por favor, envie a foto do comprovante PIX.");
                }
                break;
        }

    } catch(err){
        console.log("ERRO:", err.message);
    }
});

async function finalizarPedido(msg,user,id){
    const cardapio = carregarCardapio();
    const total=calcularTotal(user.pedido, cardapio);
    try{
        await axios.post('http://localhost:3000/pedidos',{
            id: Date.now(),
            cliente: path.basename(CLIENTE_PATH),
            pedido: user.pedido.map(i=>`${i.quantidade}x ${i.nome}`).join(', '),
            endereco:user.endereco,
            pagamento:user.pagamento,
            troco:user.troco||'',
            total:total,
            hora:new Date().toLocaleTimeString()
        });
        await msg.reply(`✅ Pedido confirmado!\n🍔 ${user.pedido.map(i=>`${i.quantidade}x ${i.nome}`).join(', ')}\n📍 ${user.endereco}\n💳 ${user.pagamento}\n💰 Total: R$${total}\nSeu pedido está sendo preparado 👨‍🍳🔥`);
        delete clientes[id];
    }catch(e){
        console.log("Erro painel:", e.message);
        await msg.reply("Pedido recebido 👍 (modo local — não chegou no painel)");
    }
}

client.initialize();
