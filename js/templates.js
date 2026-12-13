/*
 * Modelos de post. ⟦…⟧ = campo a preencher (F2 vai para o próximo).
 * Termos técnicos ficam no original em inglês (phishing, payload, PoC, timeline...), como a comunidade usa,
 * sem tradução ao pé da letra ("isca", "prova de conceito"); cada modelo fecha com um aviso sobre isso.
 */
(() => {
    const WS = window.WS || (window.WS = {});
    const F = '```';
    const termos = (lista) => `*Termos técnicos como ${lista} foram mantidos em inglês, como são usados na comunidade de segurança.*`;

    const ameaca = `*⟦Contexto em uma linha: o que foi analisado, quando e como. Ex.: Análise estática de um phishing encontrado em dezembro de 2026. Nenhum payload foi executado durante a análise.⟧*

## TL;DR

⟦O que a vítima vê, o que acontece de verdade e o nome da técnica, em poucas linhas.⟧

---

## 1. O phishing

⟦Cole aqui o print do phishing (Ctrl+V).⟧

Elementos de engenharia social usados:

| Elemento | Objetivo |
|---|---|
| ⟦Elemento visual⟧ | ⟦Por que ele convence a vítima⟧ |

**⟦Regra de ouro para o leitor. Ex.: a Cloudflare nunca pede para você abrir o Executar, o CMD ou o PowerShell.⟧**

---

## 2. ⟦O comando injetado / o payload⟧

${F}text
⟦Cole o comando ou trecho do payload exatamente como foi encontrado.⟧
${F}

### Análise trecho por trecho

#### \`⟦trecho⟧\`
⟦O que esse trecho faz e por que o atacante escreveu assim.⟧

---

## 3. Cadeia de infecção (resumo)

${F}
⟦Origem: site comprometido, e-mail, anúncio...⟧
        │
        ▼
⟦Ação da vítima⟧
        │
        ▼
⟦Download / execução⟧
        │
        ▼
⟦Payload final⟧
${F}

## 4. O que esse tipo de ataque costuma entregar

⟦Payload confirmado ou, se não foi obtido, o que campanhas semelhantes entregam (deixe claro que não está confirmado).⟧

## 5. Indicadores de Comprometimento (IoCs)

| Tipo | Valor |
|---|---|
| ⟦IP / URL / Arquivo / Hash⟧ | \`⟦valor com defang⟧\` |

## 6. Se você ⟦executou o comando / caiu no golpe⟧

1. ⟦Primeira ação de contenção. Ex.: desconecte a máquina da rede.⟧
2. ⟦Próximo passo⟧

## 7. Como se proteger

- **Regra de ouro:** ⟦...⟧
- ⟦Controle técnico para empresas⟧

---

*Os IoCs estão "defanged" (\`[.]\`, \`hxxp\`) para evitar cliques acidentais.*

${termos('phishing, payload e IoC')}
`;

    const vulnerabilidade = `*⟦Contexto: programa (público/privado), se o report foi corrigido e se a divulgação foi autorizada.⟧*

## TL;DR

⟦Tipo de falha, onde estava e o impacto, em 2 ou 3 linhas.⟧

| Campo | Valor |
|---|---|
| Tipo | ⟦Ex.: Reflected XSS (CWE-79)⟧ |
| Severidade | ⟦Baixa / Média / Alta / Crítica (CVSS x.x)⟧ |
| Alvo | ⟦Programa privado / domínio anonimizado⟧ |
| Status | ⟦New / Triaged / Resolved / Bounty⟧ |

---

## 1. O que é ⟦a vulnerabilidade⟧?

⟦Explicação simples e direta, para quem não é da área.⟧

## 2. Como encontrei

⟦Recon, o comportamento estranho e o insight que levou ao achado.⟧

## 3. Proof of Concept (PoC)

1. ⟦Passo⟧
2. ⟦Passo⟧

${F}http
⟦Requisição ou payload utilizado⟧
${F}

⟦Cole aqui o print da evidência (Ctrl+V).⟧

## 4. Impacto

⟦O que um atacante conseguiria fazer na prática.⟧

## 5. Correção recomendada

- ⟦Ex.: escapar a entrada de acordo com o contexto de saída (HTML, atributo, JS).⟧

## 6. Timeline

| Data | Evento |
|---|---|
| ⟦AAAA-MM-DD⟧ | Report enviado |
| ⟦AAAA-MM-DD⟧ | ⟦Triaged / Resolved / Bounty⟧ |

## Referências

- ⟦[Título da referência](https://...)⟧

---

${termos('bug bounty, report, payload, PoC e timeline')}
`;

    const pesquisa = `*⟦Por que estudei isso e o que o leitor vai encontrar aqui.⟧*

## TL;DR

⟦A ideia principal em poucas linhas.⟧

---

## 1. Conceito

⟦Como a técnica ou tecnologia funciona.⟧

## 2. Laboratório

| Item | Detalhe |
|---|---|
| ⟦Máquina atacante⟧ | ⟦Ex.: Kali 2026.4⟧ |
| ⟦Alvo⟧ | ⟦Ex.: Windows 11 (VM isolada)⟧ |
| ⟦Ferramentas⟧ | ⟦...⟧ |

## 3. Execução (Red Team)

${F}bash
⟦Comandos utilizados⟧
${F}

⟦Cole aqui os prints (Ctrl+V).⟧

## 4. Detecção (Blue Team)

⟦Que rastros ficam: logs, eventos, artefatos.⟧

${F}yaml
⟦Regra de detecção (Sigma, YARA, KQL...)⟧
${F}

## 5. Mitigação

- ⟦...⟧

## 6. Conclusão

⟦O que ficou de aprendizado.⟧

## Referências

- ⟦[Título da referência](https://...)⟧

---

${termos('Red Team, Blue Team e payload')}
`;

    WS.MODELOS = [
        {
            id: 'ameaca', nome: 'Ameaça', secao: 'achados', tipo: 'ameaça', cor: 'azul',
            descricao: 'Phishing, golpe ou malware visto em campo: o phishing, análise do payload, cadeia de infecção, IoCs e resposta.',
            tags: ['phishing', 'malware', 'ioc'], corpo: ameaca,
        },
        {
            id: 'vulnerabilidade', nome: 'Vulnerabilidade', secao: 'achados', tipo: 'vulnerabilidade', cor: 'vermelho',
            descricao: 'Bug bounty, pentest ou disclosure: resumo, PoC, impacto, correção e timeline.',
            tags: ['bug bounty'], corpo: vulnerabilidade,
        },
        {
            id: 'pesquisa', nome: 'Pesquisa & Estudo', secao: 'pesquisas', tipo: null, cor: 'roxo',
            descricao: 'Estudo ou laboratório: conceito, execução (red), detecção (blue), mitigação e referências.',
            tags: [], corpo: pesquisa,
        },
        {
            id: 'branco', nome: 'Em branco', secao: 'pesquisas', tipo: null, cor: 'neutro',
            descricao: 'Só o cabeçalho; você escolhe a seção e escreve do zero.',
            tags: [], corpo: '',
        },
    ];
})();
