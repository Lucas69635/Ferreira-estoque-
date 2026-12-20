# Modo offline do Ferreira

## O que esta etapa permite
- Guarda localmente respostas GET do Supabase que já foram carregadas enquanto o aparelho estava online.
- Permite registrar entrada, saída, perda e transferência usando produtos e câmaras já sincronizados.
- Mantém as movimentações offline em uma fila local do navegador (IndexedDB).
- Mostra aviso de falta de conexão e quantidade de operações pendentes.
- Reenvia a fila quando a internet volta, com uma referência única para evitar duplicidade.

## Limitações importantes
- O primeiro acesso e a primeira carga de dados precisam acontecer com internet.
- O cadastro/edição de produtos e câmaras ainda exige internet.
- Consultas do Juninho que dependem de serviços externos podem não funcionar sem internet; uma movimentação preparada e confirmada pode ficar na fila local.
- Os dados locais pertencem ao aparelho e ao perfil/navegador. O que foi feito offline no celular não aparece no notebook até a sincronização.
- O saldo offline é uma cópia local. Se os dois aparelhos registrarem saídas offline ao mesmo tempo, a validação final precisa ser conferida quando sincronizar; não usar o modo offline simultâneo nos dois aparelhos para movimentar o mesmo estoque.

## Passos obrigatórios antes de publicar
1. No Supabase, executar supabase/migrations/20261220_offline_movimentacoes.sql.
2. Publicar index.html, offline.js e sw.js juntos no Netlify.
3. Em cada aparelho, abrir o aplicativo conectado à internet, entrar e aguardar o estoque carregar.
4. Fechar e abrir o PWA novamente para atualizar o service worker e armazenar as bibliotecas externas.
5. Testar offline em ambiente controlado: uma entrada, uma saída dentro do saldo, uma perda e uma transferência; depois reconectar e conferir histórico/saldo no banco.
6. Testar também uma tentativa de saída acima do saldo e uma queda de conexão durante sincronização.

## Idempotência
A coluna offline_ref e o índice único parcial são necessários para que uma repetição de envio não duplique o movimento. Não publicar o novo código antes de executar a migração SQL.
