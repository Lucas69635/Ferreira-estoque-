# Modo offline do Ferreira

## O que esta etapa permite
- Guarda localmente respostas do Supabase carregadas enquanto o aparelho estava online.
- Reutiliza o saldo carregado no aparelho para validar saídas, perdas e transferências quando estiver sem internet.
- Permite registrar entradas, saídas, perdas e transferências na fila local do navegador (IndexedDB).
- Atualiza a visualização local projetando as movimentações pendentes sobre a última cópia de estoque.
- Mostra aviso de falta de conexão e quantidade de movimentos pendentes.
- Reenvia a fila quando a internet volta, com uma referência única para evitar duplicidade.

## Limitações importantes
- O primeiro acesso e a primeira carga completa de dados precisam acontecer com internet.
- O cadastro/edição de produtos e câmaras ainda exige internet.
- Consultas do Juninho que dependem de serviços externos podem não funcionar sem internet; movimentos preparados e confirmados podem ser enfileirados.
- Os dados locais pertencem ao aparelho e ao navegador. O que foi feito offline no celular não aparece no notebook até a sincronização.
- O saldo offline é uma cópia local. Não movimentar o mesmo estoque offline em dois aparelhos ao mesmo tempo. O saldo será revalidado pelo banco ao sincronizar; movimentos recusados permanecem pendentes para conferência, não devem ser apagados automaticamente.

## Preparação por aparelho
1. Abrir o aplicativo conectado à internet e entrar.
2. Aguardar o painel carregar completamente (produtos, câmaras e saldos).
3. Fechar e abrir o aplicativo novamente para garantir que o service worker e as bibliotecas estejam armazenados.
4. Só então testar a operação sem internet.

## Testes obrigatórios antes de publicar
1. Confirmar que a migração SQL supabase/migrations/20261220_offline_movimentacoes.sql foi executada.
2. Em ambiente controlado, testar entrada, saída dentro do saldo, perda e transferência offline.
3. Testar saída acima do saldo e confirmar bloqueio usando o saldo salvo.
4. Reconectar e confirmar que cada movimento aparece uma única vez no banco e no histórico.
5. Simular queda de conexão durante sincronização e confirmar que a fila permanece.
6. Testar conflito: não usar dois aparelhos offline simultaneamente para movimentar o mesmo estoque.
7. Testar leitor USB no notebook e câmera/lanterna no Android.

## Idempotência
A coluna offline_ref e o índice único parcial são necessários para que uma repetição de envio não duplique o movimento. A migração já foi executada no projeto Supabase informado; confirmar novamente apenas se o projeto de backend mudar. Não publicar antes de concluir os testes.
