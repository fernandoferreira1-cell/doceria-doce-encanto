<?php
// Informa ao navegador que este arquivo PHP sempre vai responder em formato JSON
header('Content-Type: application/json; charset=utf-8');

// 1. LÊ AS CREDENCIAIS DO SUPABASE (configuradas na Vercel em Environment Variables)
// Usar variáveis de ambiente evita deixar senhas expostas no GitHub
$supabaseUrl = getenv('SUPABASE_URL') ?: ($_ENV['SUPABASE_URL'] ?? '');
$supabaseKey = getenv('SUPABASE_KEY') ?: ($_ENV['SUPABASE_KEY'] ?? '');

// Remove uma eventual barra "/" no final da URL para evitar erros de endereço
$supabaseUrl = rtrim($supabaseUrl, '/');

// Verifica se as variáveis foram configuradas corretamente
if (!$supabaseUrl || !$supabaseKey) {
    http_response_code(500);
    echo json_encode([
        'erro' => 'As variáveis SUPABASE_URL e SUPABASE_KEY não foram configuradas na Vercel.'
    ]);
    exit;
}

// Endereço da tabela "pedidos" na API REST do Supabase
$endpointBase = $supabaseUrl . '/rest/v1/pedidos';

/**
 * Função auxiliar que faz a comunicação HTTP entre o nosso PHP e o Supabase usando cURL.
 * $url    = endereço do Supabase
 * $metodo = GET (buscar), POST (inserir) ou PATCH (alterar)
 * $chave  = chave de acesso do Supabase
 * $dados  = array com os dados do pedido (usado no POST e PATCH)
 */
function chamarSupabase($url, $metodo, $chave, $dados = null) {
    // Inicia uma requisição cURL
    $ch = curl_init($url);

    // Cabeçalhos obrigatórios para o Supabase aceitar a requisição
    $headers = [
        'apikey: ' . $chave,
        'Content-Type: application/json',
        'Prefer: return=representation' // Pede para o Supabase devolver o registro salvo/alterado
    ];

    // Compatibilidade: chaves antigas (JWT) precisam também do cabeçalho Authorization;
    // chaves novas (sb_secret_ ou sb_publishable_) usam apenas o cabeçalho apikey
    if (!str_starts_with($chave, 'sb_')) {
        $headers[] = 'Authorization: Bearer ' . $chave;
    }

    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);  // Retorna a resposta como texto em vez de imprimir direto
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $metodo); // Define o método (GET, POST ou PATCH)
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);   // Anexa os cabeçalhos

    // Se houver dados (caso de Inserir ou Alterar), converte o array PHP para JSON e envia no corpo
    if ($dados !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($dados));
    }

    // Executa a requisição e captura a resposta e o código HTTP (ex: 200, 201, 400)
    $resposta = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $erroCurl = curl_error($ch);
    curl_close($ch);

    // Se houve falha de rede no servidor
    if ($erroCurl) {
        return ['status' => 500, 'corpo' => json_encode(['erro' => 'Erro de conexão: ' . $erroCurl])];
    }

    return ['status' => $httpCode, 'corpo' => $resposta];
}

// Descobre qual operação o JavaScript pediu (GET, POST ou PATCH)
$metodo = $_SERVER['REQUEST_METHOD'];

// =========================================================================
// OPERAÇÃO 1: LISTAR PEDIDOS (GET)
// =========================================================================
if ($metodo === 'GET') {
    // Pede todas as colunas (*) ordenadas pelo ID mais recente primeiro (id.desc)
    $resultado = chamarSupabase($endpointBase . '?select=*&order=id.desc', 'GET', $supabaseKey);

    http_response_code($resultado['status']);
    echo $resultado['corpo'];
    exit;
}

// Lê os dados JSON enviados pelo JavaScript no corpo da requisição (para POST e PATCH)
$dadosRecebidos = json_decode(file_get_contents('php://input'), true);

// =========================================================================
// OPERAÇÃO 2: INSERIR NOVO PEDIDO (POST) - CASO DE USO INSERIR
// =========================================================================
if ($metodo === 'POST') {
    // Validação simples no servidor: cliente e doce não podem vir vazios
    if (empty(trim($dadosRecebidos['cliente'] ?? '')) || empty(trim($dadosRecebidos['doce'] ?? ''))) {
        http_response_code(400);
        echo json_encode(['erro' => 'Preencha o nome do cliente e o doce.']);
        exit;
    }

    // Monta apenas os campos permitidos para salvar no banco
    $novoPedido = [
        'cliente'    => trim($dadosRecebidos['cliente']),
        'doce'       => trim($dadosRecebidos['doce']),
        'quantidade' => max(1, intval($dadosRecebidos['quantidade'] ?? 1)), // Garante número >= 1
        'observacao' => trim($dadosRecebidos['observacao'] ?? ''),
        'status'     => $dadosRecebidos['status'] ?? 'Pendente'
    ];

    // Envia via POST para o Supabase criar o registro
    $resultado = chamarSupabase($endpointBase, 'POST', $supabaseKey, $novoPedido);

    http_response_code($resultado['status']);
    echo $resultado['corpo'];
    exit;
}

// =========================================================================
// OPERAÇÃO 3: ALTERAR PEDIDO EXISTENTE (PATCH) - CASO DE USO ALTERAR
// =========================================================================
if ($metodo === 'PATCH') {
    // Converte o ID para número inteiro (segurança contra manipulação de texto na URL)
    $id = intval($dadosRecebidos['id'] ?? 0);

    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['erro' => 'ID do pedido inválido para alteração.']);
        exit;
    }

    if (empty(trim($dadosRecebidos['cliente'] ?? '')) || empty(trim($dadosRecebidos['doce'] ?? ''))) {
        http_response_code(400);
        echo json_encode(['erro' => 'Preencha o nome do cliente e o doce.']);
        exit;
    }

    // Monta os novos valores que vão substituir os antigos naquele ID
    $pedidoAtualizado = [
        'cliente'    => trim($dadosRecebidos['cliente']),
        'doce'       => trim($dadosRecebidos['doce']),
        'quantidade' => max(1, intval($dadosRecebidos['quantidade'] ?? 1)),
        'observacao' => trim($dadosRecebidos['observacao'] ?? ''),
        'status'     => $dadosRecebidos['status'] ?? 'Pendente'
    ];

    // "?id=eq.$id" diz ao Supabase: "altere SOMENTE a linha onde o id for igual a $id"
    $resultado = chamarSupabase($endpointBase . '?id=eq.' . $id, 'PATCH', $supabaseKey, $pedidoAtualizado);

    http_response_code($resultado['status']);
    echo $resultado['corpo'];
    exit;
}

// Se alguém tentar usar um método não suportado (ex: DELETE)
http_response_code(405);
echo json_encode(['erro' => 'Método não permitido.']);