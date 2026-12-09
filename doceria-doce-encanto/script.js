// Endereço do nosso backend PHP (funciona automaticamente no mesmo domínio da Vercel)
const API_URL = '/api/pedidos.php';

// Captura os elementos do HTML para podermos ler e alterar seus valores pelo JS
const form = document.getElementById('form-pedido');
const cardFormulario = document.getElementById('card-formulario');
const tituloFormulario = document.getElementById('titulo-formulario');
const divMensagem = document.getElementById('mensagem');
const tbodyPedidos = document.getElementById('lista-pedidos');

const inputId = document.getElementById('pedido-id');
const inputCliente = document.getElementById('cliente');
const inputDoce = document.getElementById('doce');
const inputQuantidade = document.getElementById('quantidade');
const inputObservacao = document.getElementById('observacao');
const inputStatus = document.getElementById('status');

const btnSalvar = document.getElementById('btn-salvar');
const btnCancelar = document.getElementById('btn-cancelar');
const btnAtualizar = document.getElementById('btn-atualizar');

// Guarda na memória a lista atual de pedidos carregados do banco (facilita na hora de editar)
let pedidosEmMemoria = [];

/**
 * Mostra uma mensagem temporária de sucesso ou erro acima do formulário.
 */
function mostrarMensagem(texto, tipo) {
  divMensagem.textContent = texto;
  divMensagem.className = `mensagem ${tipo}`; // Aplica "sucesso" ou "erro"

  // Esconde a mensagem automaticamente após 4 segundos
  setTimeout(() => {
    divMensagem.className = 'mensagem oculto';
  }, 4000);
}

/**
 * Protege a tabela contra caracteres especiais de HTML (segurança básica contra XSS).
 */
function escaparTexto(texto) {
  const div = document.createElement('div');
  div.textContent = texto ?? '';
  return div.innerHTML;
}

/**
 * Escolhe a classe CSS certa para colorir a etiqueta do status.
 */
function obterClasseStatus(status) {
  if (status === 'Pronto') return 'badge-pronto';
  if (status === 'Em preparo') return 'badge-preparo';
  return 'badge-pendente';
}

/**
 * BUSCAR (GET): Pede ao PHP a lista de pedidos salvos no Supabase e desenha a tabela.
 */
async function carregarPedidos() {
  tbodyPedidos.innerHTML = '<tr><td colspan="7" class="texto-centro">Carregando encomendas...</td></tr>';

  try {
    // Faz uma requisição GET para /api/pedidos.php
    const resposta = await fetch(API_URL);
    const dados = await resposta.json();

    // Se o servidor devolveu erro (ex: 500 ou 400)
    if (!resposta.ok) {
      throw new Error(dados.erro || 'Não foi possível carregar os pedidos.');
    }

    // Salva os pedidos na variável global para usar no botão "Editar"
    pedidosEmMemoria = dados;

    // Se ainda não houver nenhum pedido no banco
    if (dados.length === 0) {
      tbodyPedidos.innerHTML = '<tr><td colspan="7" class="texto-centro">Nenhuma encomenda cadastrada ainda.</td></tr>';
      return;
    }

    // Monta as linhas (<tr>) da tabela com cada pedido recebido
    tbodyPedidos.innerHTML = dados.map((pedido) => `
      <tr>
        <td>#${pedido.id}</td>
        <td><strong>${escaparTexto(pedido.cliente)}</strong></td>
        <td>${escaparTexto(pedido.doce)}</td>
        <td>${pedido.quantidade}</td>
        <td>${escaparTexto(pedido.observacao || '-')}</td>
        <td>
          <span class="badge ${obterClasseStatus(pedido.status)}">
            ${escaparTexto(pedido.status)}
          </span>
        </td>
        <td>
          <button type="button" class="btn btn-editar" onclick="iniciarEdicao(${pedido.id})">
            Editar
          </button>
        </td>
      </tr>
    `).join('');

  } catch (erro) {
    tbodyPedidos.innerHTML = '<tr><td colspan="7" class="texto-centro">Erro ao carregar encomendas.</td></tr>';
    mostrarMensagem(erro.message, 'erro');
  }
}

/**
 * PREPARA O MODO ALTERAR:
 * Chamada quando o usuário clica no botão "Editar" de uma linha da tabela.
 */
function iniciarEdicao(id) {
  // Procura o pedido clicado dentro da lista salva na memória
  const pedido = pedidosEmMemoria.find((item) => item.id === id);
  if (!pedido) return;

  // Preenche o formulário com os dados atuais daquele pedido
  inputId.value = pedido.id; // Preenche o campo oculto! É isso que ativa o modo ALTERAR
  inputCliente.value = pedido.cliente;
  inputDoce.value = pedido.doce;
  inputQuantidade.value = pedido.quantidade;
  inputObservacao.value = pedido.observacao || '';
  inputStatus.value = pedido.status;

  // Muda o visual do formulário para deixar claro que estamos editando
  tituloFormulario.textContent = `Editando Encomenda #${pedido.id}`;
  btnSalvar.textContent = 'Atualizar Encomenda';
  btnCancelar.classList.remove('oculto');
  cardFormulario.classList.add('modo-edicao');

  // Rola a tela suavemente para o topo (onde fica o formulário)
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * VOLTA PARA O MODO INSERIR:
 * Limpa o formulário e apaga o ID oculto.
 */
function cancelarEdicao() {
  form.reset();
  inputId.value = ''; // Esvazia o campo oculto -> próximo envio será um novo cadastro
  tituloFormulario.textContent = 'Nova Encomenda';
  btnSalvar.textContent = 'Salvar Encomenda';
  btnCancelar.classList.add('oculto');
  cardFormulario.classList.remove('modo-edicao');
}

/**
 * ENVIO DO FORMULÁRIO (INSERIR OU ALTERAR):
 * Decide automaticamente se manda POST (novo) ou PATCH (alteração).
 */
form.addEventListener('submit', async (evento) => {
  // Impede que o navegador recarregue a página ao enviar o formulário
  evento.preventDefault();

  // Verifica se estamos editando (tem ID preenchido) ou criando um novo (ID vazio)
  const estaEditando = inputId.value !== '';
  const metodo = estaEditando ? 'PATCH' : 'POST';

  // Monta o objeto JSON com os dados digitados pelo usuário
  const dadosPedido = {
    cliente: inputCliente.value.trim(),
    doce: inputDoce.value,
    quantidade: Number(inputQuantidade.value),
    observacao: inputObservacao.value.trim(),
    status: inputStatus.value
  };

  // Se for alteração, inclui o ID do registro que queremos atualizar
  if (estaEditando) {
    dadosPedido.id = Number(inputId.value);
  }

  // Desabilita o botão temporariamente para evitar cliques duplos
  btnSalvar.disabled = true;

  try {
    // Envia os dados para o backend PHP
    const resposta = await fetch(API_URL, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dadosPedido)
    });

    const resultado = await resposta.json();

    if (!resposta.ok) {
      throw new Error(resultado.erro || 'Erro ao salvar no banco de dados.');
    }

    // Mostra aviso correspondente à ação feita
    if (estaEditando) {
      mostrarMensagem(`Encomenda #${dadosPedido.id} atualizada com sucesso!`, 'sucesso');
    } else {
      mostrarMensagem('Nova encomenda cadastrada com sucesso!', 'sucesso');
    }

    // Limpa o formulário e recarrega a tabela com os dados atualizados do banco
    cancelarEdicao();
    await carregarPedidos();

  } catch (erro) {
    mostrarMensagem(erro.message, 'erro');
  } finally {
    // Reabilita o botão ao terminar
    btnSalvar.disabled = false;
  }
});

// Eventos dos botões auxiliares
btnCancelar.addEventListener('click', cancelarEdicao);
btnAtualizar.addEventListener('click', carregarPedidos);

// Assim que a página termina de abrir, carrega os pedidos automaticamente
document.addEventListener('DOMContentLoaded', carregarPedidos);