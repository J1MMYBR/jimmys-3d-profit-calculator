# CLAUDE.md

Calculadora de custos, preços e gestão de projetos de impressão 3D (venda de peças impressas e protótipos com hardware, como ESP32). Roda 100% no navegador, sem backend, e é publicada no GitHub Pages.

## Comandos

```bash
npm run dev      # Vite em http://localhost:5173/jimmys-3d-profit-calculator/ (porta fixa)
npm test         # Vitest (src/lib/__tests__)
npm run build    # tsc -b && vite build -> dist/
```

Valide com `npm test` e `npm run build`. O `tsconfig` usa `strict`, `noUnusedLocals` e `noUnusedParameters`, então variáveis sem uso quebram o build. O deploy roda no push para `main` (`.github/workflows/deploy.yml`). O `base` do Vite é `/jimmys-3d-profit-calculator/`.

## Stack

React 19, TypeScript, Vite 6, Tailwind v4 (`@tailwindcss/vite`, sem `tailwind.config`), lucide-react, JSZip e Vitest. Não há roteador nem biblioteca de estado.

## Arquitetura

- `src/App.tsx` guarda todo o `AppState` e o repassa às abas por props. As abas (`ActiveTab`) são `calculator`, `projects`, `finance`, `analytics` e `settings`.
- `src/types.ts` define o modelo de dados: `AppState`, `Project`, `ProjectOrder`, `FinancialEntry`, `PrinterSettings`.
- `src/lib/` concentra a lógica pura, que é testável e não depende de React:
  - `calculations.ts`: custo por projeto (`calculateProjectMetrics`), métricas por pedido (`calculateOrderMetrics`), dashboard e payback (`calculateDashboardSummary`), contas a pagar e a receber (`calculateFinanceSummary`) e orçamento para WhatsApp.
  - `slicerParser.ts`: lê `.gcode`, `.gcode.3mf`, `.3mf` e `.stl`. Sem fatiar, estima o volume da malha por tetraedros assinados e aplica as matrizes de transformação do 3MF.
  - `bomParser.ts`: extrai a lista de peças ("You will need") da descrição do modelo.
  - `defaults.ts`: tem `getDefaultState()` e `normalizeState()`. Todo JSON importado, carregado ou vindo do Gist passa por `normalizeState`.
  - `storage.ts` e `indexedDb.ts`: o IndexedDB é o armazenamento principal. O `localStorage` é um espelho leve, sem miniaturas quando a cota estoura. As chaves são `makercalc3d_state_v1`, `makercalc3d_theme` e `jimmys3d_gist_config_v1`.
  - `gistSync.ts`: sincronização com um Gist privado em dois arquivos, `jimmys3d-state.json` e `jimmys3d-thumbnails.json`.
  - `syncMerge.ts`: merge de 3 vias (base × local × nuvem). Listas com `id` são mescladas item a item, objetos campo a campo. Uma edição vence uma exclusão. Quando o mesmo campo muda nos dois lados, vence o valor local.
- O `runSync` em `App.tsx` é sempre automático:
  - Dispara 2s depois de cada alteração. Também dispara ao abrir a página, ao voltar do segundo plano, ao focar a janela e ao reconectar.
  - Ao ir para o segundo plano ou fechar a página, envia na hora o que estiver pendente.
  - A base, que é o último estado sincronizado, fica no IndexedDB (`jimmys3d_sync_base_v1`).
  - Sem base e com a nuvem diferente (1ª conexão), o usuário escolhe entre mesclar, usar a nuvem ou sobrescrever.
  - Nunca substitua o estado local inteiro pela nuvem fora dessas escolhas explícitas.

## Regras de negócio

- O `status` do projeto define o que entra no dashboard. `Ideia` e `A Fazer` não entram em nada. `Em Andamento` entra no custo realizado e no capital empatado. `Vendido` entra em custo, faturamento, lucro e payback.
- Projetos com `orders[]` não usam o próprio `status`. O dashboard agrega cada `ProjectOrder` (`Em Andamento`, `Vendido` ou `Perda / Falha`). A perda subtrai do lucro. Os pedidos guardam snapshots unitários (`unitCostSnapshot`, `unitWearSnapshot`, `unitHoursSnapshot`) congelados na criação. Mudar as configurações depois não pode alterar pedidos antigos.
- O custo é filamento (purga pelo preço do 1º filamento) + energia + desgaste (amortização por hora + manutenção por hora) + falha (% sobre filamento, energia e desgaste) + mão de obra + extras.
- O valor total da impressora é o preço à vista ou `installmentsCount × installmentValue`, e é o alvo do payback. A amortização por hora tem duas partes:
  - Depreciação: `(cashPrice − residualValue) ÷ lifespanHours`. No parcelado, `cashPrice` é o valor de nota.
  - Juros do parcelamento: `(total parcelado − cashPrice) ÷ lifespanHours`.
- `expectedHoursPerMonth` só alimenta projeções (`getPrinterUsageInsights`) e não entra no custo.
- O payback soma lucro líquido e desgaste recuperado das vendas e compara com o valor total da impressora.
- O preço sugerido é `(custo × (1 + markup) + tarifaFixa × qty) ÷ (1 − taxa% − imposto%)`.
- O lucro desconta a taxa percentual, a tarifa fixa por unidade e o imposto. Os canais de venda (`settings.salesChannels`) e o imposto padrão (`settings.taxPercent`) são editáveis. Cada projeto e cada pedido guarda uma cópia própria de `marketplaceFeePercent`, `marketplaceFixedFee` e `taxPercent`.
- Atenção: `marginPercent` e `realMargin` são **markup sobre o custo**. A margem sobre o preço é `priceMargin`.

## Convenções

- A UI, os textos, os comentários e as mensagens de commit são em português (pt-BR). Os commits seguem o padrão `feat:` / `fix:` com descrição em português.
- Valores monetários passam por `formatBRL`. Datas de lançamentos usam `YYYY-MM-DD`.
- Em `src/lib`, as funções usam o padrão defensivo `Math.max(0, Number(x) || 0)`, porque os dados podem vir de JSONs antigos ou incompletos.
- Todo campo novo em `AppState` ou `Project` precisa de default em `getDefaultState` e de tratamento em `normalizeState`, mantendo a compatibilidade com backups v1. Ele também precisa passar pelo Gist sync.
- Lógica nova de cálculo vai para `src/lib` com teste no Vitest, não dentro dos componentes.
- Nada de backend nem de serviços externos além da API de Gists do GitHub. O token do Gist fica só no `localStorage` do usuário.
- O `README.md` e o `GEMINI.md` estão parcialmente desatualizados. Na dúvida, o código é a fonte da verdade.
