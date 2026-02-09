async function fetchNome() {
    const res = await fetch('/nome');
    const data = await res.json();
    document.getElementById('nome').value = data.nome;
}
async function salvarNome() {
    const nome = document.getElementById('nome').value;
    await fetch('/nome', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ nome }) });
    alert('Nome salvo!');
}

async function fetchCardapio() {
    const res = await fetch('/cardapio');
    const data = await res.json();
    document.getElementById('cardapio').value = JSON.stringify(data, null, 2);
}
async function salvarCardapio() {
    const cardapio = JSON.parse(document.getElementById('cardapio').value);
    await fetch('/cardapio', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(cardapio) });
    alert('Cardápio salvo!');
}

async function fetchPedidos() {
    const res = await fetch('/pedidos');
    const data = await res.json();
    const ul = document.getElementById('pedidos');
    ul.innerHTML = '';
    data.forEach(p => {
        const li = document.createElement('li');
        li.innerText = `[${p.hora}] ${p.de}: ${p.mensagem}`;
        ul.appendChild(li);
    });
}

// Atualiza painel a cada 5 segundos
setInterval(fetchPedidos, 5000);
fetchNome();
fetchCardapio();
fetchPedidos();
