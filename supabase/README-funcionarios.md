# Gestão de funcionários — implantação segura

Esta função cria usuários no Supabase Auth e grava as permissões na tabela `public.funcionarios`. A chave `service_role` é usada somente no servidor e nunca deve ser colocada no `index.html`.

## Pré-requisitos

A tabela `public.funcionarios` precisa conter:
- `user_id` (UUID, vinculado ao usuário do Auth)
- `nome` (texto)
- `ativo` e `admin` (boolean)
- `pode_entrada`, `pode_retirada`, `pode_perda`, `pode_transferencia`, `pode_ver_historico`, `pode_relatorios`, `pode_configurar` (boolean)

O administrador que fará a operação precisa ter uma linha nessa tabela com `ativo = true` e `admin = true`.

## Publicar a função no Supabase

1. Instale o Supabase CLI em um computador e entre na sua conta.
2. Na pasta do projeto, vincule o projeto correto: `supabase link --project-ref hmfnouryuufjkgwzygpm`.
3. Publique: `supabase functions deploy gerenciar-funcionarios`.
4. Não desative a verificação JWT. A função valida o usuário autenticado e confirma no banco que ele é administrador ativo.
5. O Supabase fornece as variáveis `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente da função. Não copie a chave service role para o navegador, GitHub ou Netlify.

## Contrato HTTP

Enviar POST autenticado para `/functions/v1/gerenciar-funcionarios`.

Criar:
```json
{
  "action": "create",
  "nome": "Nome do funcionário",
  "email": "funcionario@exemplo.com",
  "password": "senha-com-pelo-menos-8",
  "pode_entrada": true,
  "pode_retirada": false,
  "pode_perda": false,
  "pode_transferencia": false,
  "pode_ver_historico": false,
  "pode_relatorios": false,
  "pode_configurar": false
}
```

Atualizar permissões:
```json
{
  "action": "update",
  "user_id": "UUID do funcionário",
  "nome": "Nome do funcionário",
  "ativo": true,
  "pode_entrada": true,
  "pode_retirada": false,
  "pode_perda": false,
  "pode_transferencia": false,
  "pode_ver_historico": false,
  "pode_relatorios": false,
  "pode_configurar": false
}
```

A função não permite criar ou editar outro administrador e impede que o administrador altere as próprias permissões. Teste primeiro com uma conta secundária e sem registrar movimentações reais.
