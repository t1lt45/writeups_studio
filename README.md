# Writeup Studio

Editor de writeups, reports e estudos para o blog [tiltas.me](https://tiltas.me) (repositório `t1lt45.github.io`).
Você escreve em markdown, cola prints e IoCs, e vê o post **exatamente como vai ficar no blog**: mesmo cabeçalho, mesmo CSS e mesma estrutura de seções do post do ClickFix.

Roda no navegador, sem instalar nada e sem servidor: Windows, macOS e Linux.

![Writeup Studio: modelo de ameaça no modo dividido, editor à esquerda e prévia do blog à direita](assets/screenshot.png)

## Como usar

1. Abra **https://tiltas.me/writeups_studio/** no **Chrome, Edge ou Brave**, ou o `index.html` deste repositório (duplo clique já funciona).
2. Clique em **conectar pasta do blog** e escolha a pasta do repositório `t1lt45.github.io`.
3. **+ novo** e escolha um modelo:
   - **Ameaça** (achados): o phishing, análise do comando/payload trecho por trecho, cadeia de infecção, IoCs, resposta e proteção.
   - **Vulnerabilidade** (achados): resumo com severidade e status (New/Triaged/Resolved/Bounty), PoC, impacto, correção e timeline do disclosure.
   - **Pesquisa & Estudo**: conceito, laboratório, execução (red), detecção (blue), mitigação e referências.
   - **Em branco**.
4. Preencha os campos `⟦…⟧` do modelo (**F2** pula para o próximo).
5. **salvar no blog** (Ctrl+S) grava `achados|pesquisas/<slug>/index.md` e as imagens na pasta do post.
6. No repositório do blog, rode `python builder.py` para gerar o HTML, confira e faça o commit.

Termos técnicos ficam no original em inglês (phishing, payload, PoC, timeline, recon...), como a comunidade de segurança usa, em vez de traduções ao pé da letra ("isca", "prova de conceito"). Cada modelo termina com um aviso curto sobre isso; ajuste a lista de termos ao que o post usar.

Sem a pasta conectada (ou no Firefox/Safari, que não deixam sites gravarem em pastas), use **exportar .zip**: extraia o zip dentro de `achados/` ou `pesquisas/` do blog.

## O que ele faz

| Recurso | Como |
|---|---|
| Prints | Cole com **Ctrl+V** no editor ou arraste a imagem. Vira `print-01.png` na pasta do post, com o `![…](print-01.png)` inserido. Renomeie ou remova pela lateral. |
| Prévia fiel | Mesmo HTML que o `builder.py` gera, com o `style.css` lido da pasta do blog (inclui mudanças ainda não publicadas). |
| Cabeçalho do post | Formulário para título, data, resumo, tags e tipo (`vulnerabilidade`/`ameaça`), com o endereço gerado do título como o builder faz. Tags já usadas no blog aparecem para clicar. |
| Defang / refang | Seleção vira `hxxp://93.94.52[.]22/...`, `evil[.]com`, `user[@]mail[.]com`, e volta. |
| IP ofuscado | Converte `1566454806`, `0x5D5E3416`, `0135.0136.064.026` para `93.94.52.22`. |
| Extrair IoCs | Acha URLs, IPs públicos, domínios, e-mails, hashes (MD5/SHA-1/SHA-256) e caminhos de arquivo e monta a tabela de IoCs já com defang. |
| Checklist | Antes de salvar: erros que o builder recusaria (título, data, tipo) bloqueiam; avisos (resumo vazio, sem tags, campos `⟦…⟧` restantes, imagem faltando ou sobrando, IP público sem defang) pedem confirmação. |
| Compatível com o builder | O builder usa Python-Markdown, que exige linha em branco antes de lista ou tabela; o app insere essa linha ao salvar. |
| Rascunhos | Tudo é salvo sozinho no navegador (IndexedDB), com as imagens. Fechar a aba não perde nada. |

## Atalhos

| Tecla | Ação |
|---|---|
| Ctrl+S | Salvar no blog (ou exportar .zip sem pasta conectada) |
| F2 | Próximo campo `⟦…⟧` |
| Ctrl+B / Ctrl+I / Ctrl+E | Negrito / itálico / código |
| Ctrl+K | Link (ou cole uma URL sobre o texto selecionado) |
| Tab / Shift+Tab | Indentar 4 espaços (exigido pelo builder em lista aninhada) / desindentar |
| Enter em item de lista | Continua a lista; Enter num item vazio encerra |

## Estrutura

```
index.html          interface
css/app.css         visual do app (paleta do blog)
js/post.js          cabeçalho, slug, tags, tempo de leitura e checagens (espelha o builder.py)
js/render.js        prévia: mesmo HTML do builder, renderizado num iframe sem scripts
js/editor.js        editor markdown: atalhos, colar prints, listas, campos ⟦…⟧
js/ioc.js           defang/refang, IP ofuscado, extração e tabela de IoCs
js/templates.js     modelos de post
js/blog.js          leitura e gravação na pasta do blog (File System Access API)
js/store.js         rascunhos e pasta escolhida (IndexedDB)
js/zip.js           exportação .zip
js/blog-css.js      cópia do style.css do blog, usada na prévia sem a pasta conectada
vendor/marked.umd.js  marked 18.4.1 (MIT), markdown -> HTML
tools/sync-blog-css.sh  atualiza js/blog-css.js a partir do blog
```

Se mudar o `style.css` do blog, rode `tools/sync-blog-css.sh` para atualizar a cópia usada na prévia sem a pasta conectada. Com a pasta conectada, a prévia já lê o CSS direto do blog.

## Privacidade

Nada sai da sua máquina: sem servidor, sem telemetria. A prévia roda num iframe sem permissão de executar scripts, então payloads colados no texto (XSS, por exemplo) não rodam. Os links da prévia abrem o blog publicado numa aba nova.
A versão online (GitHub Pages) só entrega os arquivos do app: o que você escreve continua no seu navegador e na pasta que você escolher.

## Apoie

O Writeup Studio é livre e vai continuar livre. Se ele te ajudou e você quiser apoiar o projeto: [ko-fi.com/t1lt45](https://ko-fi.com/t1lt45) ☕
