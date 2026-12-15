# Jimmy's 3D Profit Calculator — Contexto do Projeto

## 1. Visão Geral e Perfil do Usuário
Aplicação web *client-side* em arquivo único (`index.html`) para calcular custos, precificar e gerenciar projetos de impressão 3D.
- **Objetivo do usuário:** Comercializar produtos de impressão 3D pura (utilidades e decoração com pós-processamento/artesanato mínimo) e desenvolver protótipos de **impressão 3D + hardware + software** (ESP32, Raspberry Pi, sensores, insertos metálicos térmicos, etc.).
- **Hospedagem alvo:** GitHub Pages (`github.io`), rodando 100% no navegador sem backend obrigatório.

## 2. Stack e Arquitetura
- **Arquivo principal:** `index.html` (Single-File Architecture: HTML + CSS + JS juntos).
- **Estilização:** Tailwind CSS (via CDN) + CSS customizado para cabeçalho fixo (`.app-header`) e abas (`.tab-btn`, `.tab-btn.active`) com suporte a tema claro/escuro (`darkMode: 'class'`).
- **Leitura de arquivos 3D:** JSZip (`3.10.1` via CDN) para descompactação local de `.gcode.3mf` e `.3mf`.
- **Persistência:** `localStorage` (chave `makercalc3d_state_v1`), controle de sessão em `sessionStorage` (chave `jimmys3d_session_started_v1`) e backup manual via Exportar/Importar `.json`.

## 3. Regras de Negócio Financeiras (Crítico)
Cada projeto possui um `status` que define exatamente como ele impacta o Dashboard Financeiro e o Payback da impressora:
1. **`Ideia`**: Apenas gerenciamento de ideias. **Não** entra em custos, faturamento, lucro ou payback.
2. **`A Fazer`**: Apenas lista de tarefas (*to-do*). **Não** entra em custos, faturamento, lucro ou payback.
3. **`Em Andamento`**: Soma apenas no **Custo Realizado** (e aparece como capital empatado no Saldo de Caixa). **Não** entra em faturamento nem lucro.
4. **`Vendido`**: Soma no **Custo Realizado**, **Faturamento**, **Lucro Líquido**, **Saldo de Caixa** e **Payback da Impressora (ROI)**.

### Fórmula de Custo e Payback
- **Filamento:** $\sum (\text{gramas} \times \text{preço/kg} / 1000) + \text{purga}$ (calculada pelo preço do 1º filamento).
- **Energia:** $(\text{Watts} / 1000) \times \text{horas} \times \text{tarifa kWh}$.
- **Desgaste/Amortização:** $(\text{Valor Total Impressora} / \text{Vida Útil em Horas} + \text{Manutenção Fixa/h}) \times \text{horas}$.
  - A impressora pode ser configurada como **À Vista** (`cash`) ou **Parcelada** (`installments` com número de parcelas, valor da parcela e parcelas já pagas).
- **Taxa de Falha:** $(\text{Filamento} + \text{Energia} + \text{Desgaste}) \times (\text{Taxa Falha \%} / 100)$.
- **Mão de Obra:** $(\text{minutos} / 60) \times \text{valor/hora}$.
- **Hardware / Extras:** Lista dinâmica de itens (ESP32, insertos M3, parafusos, embalagem).
- **Precificação:** Edição bidirecional entre **Margem Desejada (%)** e **Preço Final (R$)**.
- **Payback (ROI):** Soma do `Lucro Líquido` + `Desgaste/Amortização` recuperado exclusivamente dos projetos com status `Vendido`, comparado ao valor total da impressora.

## 4. Funcionalidades Implementadas
- **Modal de Primeira Interação da Sessão:** Ao abrir o site em uma nova sessão, permite:
  1. Continuar com os dados salvos no `localStorage` (se existirem).
  2. Carregar um arquivo `.json` existente (clique ou *drag & drop*).
  3. Iniciar com novos dados (lista de projetos vazia e configurações padrão).
- **Importador do Fatiador (100% local):**
  - `.gcode`: Lê início e fim do arquivo (Bambu Studio, OrcaSlicer, PrusaSlicer, Cura) para extrair tempo, impressora, pesos multicor, tipos, cores e purga.
  - `.gcode.3mf`: Lê `Metadata/slice_info.config` ou `.gcode` interno via JSZip.
  - `.3mf` sem fatiar: Calcula o volume da malha 3D (`.model`) por soma de tetraedros assinados e gera estimativa automática de peso e tempo com aviso visual.
- **Dashboard no Topo:** KPIs de Custo Realizado, Faturamento, Lucro Líquido, Saldo de Caixa e barra de progresso de Payback.
- **3 Abas Principais:** `Calculadora / Simulador`, `Meus Projetos` (com filtros, busca, duplicação, edição e troca rápida de status) e `Configurações & Filamentos`.

## 5. Estrutura do JSON (`state`)
```json
{
  "settings": {
    "printerName": "Bambu Lab A1 Combo",
    "paymentType": "installments",
    "cashPrice": 3800,
    "installmentsCount": 12,
    "installmentValue": 349.90,
    "installmentsPaid": 0,
    "lifespanHours": 3000,
    "watts": 150,
    "energyPrice": 0.95,
    "defaultFailureRate": 10,
    "laborRate": 30.00,
    "maintenancePerHour": 0.50
  },
  "filaments": [
    { "id": "fil_pla", "name": "PLA", "type": "PLA", "pricePerKg": 110 }
  ],
  "projects": [
    {
      "id": "proj_123",
      "name": "Case ESP32",
      "category": "Protótipo Hardware + Software",
      "qty": 1,
      "status": "Ideia",
      "notes": "",
      "filaments": [{ "filamentId": "fil_pla", "name": "PLA", "pricePerKg": 110, "grams": 50 }],
      "purgeGrams": 0,
      "printHours": 2,
      "printMinutes": 30,
      "failureRate": 10,
      "laborMinutes": 20,
      "extras": [{ "name": "ESP32", "value": 35 }],
      "marginPercent": 100,
      "finalPriceOverride": null,
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

## 6. Diretrizes para o Agente (Antigravity)
- **Prioridade imediata ao abrir o código:** Revisar o final do `<script>` em `index.html` para garantir que a função `switchTab` e a inicialização `initUI` não estejam duplicadas ou truncadas.
- **Idioma:** Manter toda a interface, labels e mensagens em Português (pt-BR), exceto o título da marca (`Jimmy's 3D Profit Calculator`).
- **Estilo:** Manter a simplicidade de deploy estático (GitHub Pages) sem exigir build complexo, a menos que o usuário peça migração para um framework.

## 7. Roadmap / Próximas Evoluções Planejadas
1. **Sincronização na nuvem sem backend:** Salvar/ler o JSON em um **GitHub Gist Privado** usando Personal Access Token (escopo `gist`) ou usar a **File System Access API** para vincular a um arquivo local no Google Drive/OneDrive.
2. **PWA (Progressive Web App):** Adicionar `manifest.json` e Service Worker para instalar no PC/celular e usar offline.
3. **Taxas de Marketplace:** Adicionar cálculo opcional de comissão/frete (Shopee, Mercado Livre, venda direta).
4. **Relatórios e Gráficos:** Lucro mensal, lucro por categoria e exportação de orçamento em PDF para clientes.