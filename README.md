# EIXO — a central da minha vida

Aplicativo web pessoal e privado para organizar finanças, saúde, mente & vida, estudos, diário, memórias, espiritualidade, agenda, projetos e biblioteca.

## Privacidade e dados

- **Sem login, sem nuvem, sem servidor de dados.** Tudo fica no navegador do aparelho (IndexedDB).
- **Cada aparelho tem seus próprios dados.** Não há sincronização automática entre computador e celular.
  Para levar os registros de um aparelho para outro: *Dados & configurações → Exportar* em um, *Restaurar* no outro.
- **Faça backups periódicos.** O app lembra (padrão: a cada 7 dias). O backup `.json` leva os registros; o `.zip` leva também as fotografias.
- Nenhuma informação é enviada a servidores externos. As fontes são servidas pelo próprio app.

## Tecnologia

React 19 · TypeScript · Vite · Dexie (IndexedDB) · vite-plugin-pwa (instalável e offline) · Recharts · date-fns.

## Comandos

```bash
npm install      # instala as dependências
npm run dev      # ambiente de desenvolvimento (http://localhost:5173)
npm test         # testes automáticos
npm run build    # versão de produção (pasta dist/)
npm run preview  # testa a versão de produção (http://localhost:4173)
```

## Organização

```
src/
  app/            layout, menu, navegação, erros, atualização do app
  components/ui/  componentes visuais reutilizáveis
  components/photos/  fotos (miniaturas, seletor, visualizador)
  db/             banco local (versões e migrações)
  design/         identidade visual (cores, fontes, espaçamentos)
  lib/            datas, dinheiro, números, textos
  services/       backup, fotos, armazenamento, instalação, preferências
  modules/        uma pasta por área do app
tests/            testes automáticos (cálculos, backup, migrações)
```

## Regra para atualizações sem perda de dados

Nunca altere uma versão já publicada do banco em `src/db/db.ts`. Para mudar a estrutura, acrescente uma nova
`this.version(N + 1)` e, se necessário, um `.upgrade()`; e um passo correspondente em
`src/services/backup/format.ts` (para backups antigos continuarem restauráveis).
