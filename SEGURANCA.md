# Segurança dos dados no Firestore

As regras em `firestore.rules` isolam os dados de cada usuário e de cada equipe.
Elas dependem de campos "abertos" que o `index.html` grava ao lado do JSON `v`
(veja `metaDe()` no código). Por isso app e regras precisam ir juntos, nesta ordem.

## Quem pode o quê
| Documento | Lê | Grava |
|---|---|---|
| `u_<email>` (perfil) | o dono e a própria equipe | o dono (sem trocar equipe, papel, CPF, ativo); o gestor da equipe |
| `pro_<uid>` (dados PRO) | o dono e o gestor da equipe | o dono; o gestor (resultados de competição) |
| `eq_<slug>` (ficha da equipe) | qualquer usuário logado (o cadastro confere se existe) | o gestor; quem se cadastra como técnico de equipe sem técnico |
| `eq_<slug>_lib_<cpf>` (liberação) | o gestor; quem está se cadastrando, pelo CPF exato; o atleta dono | o gestor; o atleta, ao usar e ao devolver a dele |
| treinos, competições, índices | a equipe | a equipe (apagar: só o gestor) |
| `convites/<uid>` | ninguém | o próprio PRO, só com o código certo |
| `segredos/pro` | ninguém | só pelo Console |
| qualquer outra chave (`tok_` etc.) | ninguém | ninguém |

Gestor = técnico ou PRO da equipe (as regras não veem o "modo gestão" ligado).

## Como publicar (uma vez)
1. **Código PRO novo.** No Console do Firebase › Firestore, crie a coleção
   `segredos`, documento `pro`, campo `codigo` (texto, em MAIÚSCULAS, sem espaços).
   O código antigo (`BARBATO-PRO-2026`) ficou público no GitHub e deixa de valer.
2. **Publique o `index.html` novo** (GitHub Pages), ainda com as regras antigas.
3. **Migre os dados.** Abra o app publicado, entre com sua conta, abra o console
   do navegador (F12) e rode `await migrarParaRegras()`. Ela regrava todos os
   documentos com os campos novos, troca a lista de CPFs por um documento por CPF,
   apaga `eq_*_users`, `tok_*` e o `codigoPro` das equipes.
4. **Publique as regras**: cole `firestore.rules` no Console › Firestore › Regras
   e clique em Publicar (ou `firebase deploy --only firestore:rules`).

## Mudanças de comportamento
- Uma equipe que já tem técnico não aceita um segundo técnico no cadastro.
- O código PRO não aparece mais na tela do técnico (no modo em rede).
- No modo local/teste (sem Firebase) o código PRO é `PRO-LOCAL`.

## Testes
Precisa de Java 11+ e Node 18+.
```
cd testes && npm install && npm test
```
Roda o emulador do Firestore e do Auth e executa:
- `regras.test.mjs`: 52 casos das regras (acessos permitidos e tentativas de invasão);
- `app.e2e.cjs`: o `index.html` de verdade num navegador, com migração de dados
  antigos, cadastros de técnico/atleta/PRO, gestão, sincronia e exclusões (29 casos).

## Pontos em aberto
- Todo membro da equipe lê o perfil dos colegas, incluindo CPF, telefone e
  nascimento (o elenco é carregado para todos). Para a LGPD, o ideal é mover
  esses campos para um documento que só o gestor leia.
- Uma equipe criada por um PRO, sem técnico, pode ser assumida por quem se
  cadastrar como técnico com o mesmo nome de equipe.
- O técnico ainda não apaga o login (Auth) do atleta; só o Console faz isso.
