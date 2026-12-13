/* Preview: mesma página que o builder.py gera para o post, renderizada num iframe sem scripts. */
(() => {
    const WS = window.WS || (window.WS = {});
    const { SECOES, slugify } = WS.Post;

    const AUTOR = 't1lt45';
    const ABAS = [['achados', 'achados'], ['pesquisas', 'pesquisas & estudos'], ['projetos', 'projetos'],
        ['tags', 'tags'], ['sobre', 'sobre']];

    // O builder usa Python-Markdown (fenced_code, tables, sane_lists): sem autolink de URL solta
    // e sem ~~riscado~~. Desliga os dois no marked para o preview não mostrar o que o site não terá.
    const md = new marked.Marked({ gfm: true, breaks: false });
    md.use({ tokenizer: { url() { return undefined; }, del() { return undefined; } } });

    function esc(texto) {
        return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }[c]));
    }

    function cabecalho(abaAtiva) {
        const links = ABAS.map(([pasta, rotulo]) =>
            `<a href="/${pasta}/"${pasta === abaAtiva ? ' aria-current="page"' : ''}>${esc(rotulo)}</a>`).join('\n        ');
        return `<header class="site-header">
    <a class="site-title" href="/">${AUTOR}</a>
    <p class="site-subtitle">Security Researcher // Purple Team</p>
    <nav class="site-nav">
        ${links}
    </nav>
</header>`;
    }

    function htmlTags(tags) {
        if (!tags.length) return '';
        return `<span class="tags">${tags.map((t) => `<a class="tag" href="/tags/${slugify(t)}/">#${esc(t)}</a>`).join('')}</span>`;
    }

    /** Conteúdo do <main> do post, igual ao gerar_post() do builder. */
    function principal(doc) {
        const { meta } = doc;
        const corpo = WS.Post.normalizar(doc.corpo);
        const badge = meta.tipo && SECOES[doc.secao].tipos
            ? `<span class="badge badge-${slugify(meta.tipo)}">${esc(meta.tipo)}</span>` : '';
        // Com spoiler o blog publica só resumo + tópicos; a prévia mostra o post inteiro, com o selo.
        const emBreve = meta.spoiler ? '<span class="badge badge-em-breve">em breve</span>' : '';
        return `<a class="voltar" href="/${doc.secao}/">&larr; ${esc(SECOES[doc.secao].titulo.toLowerCase())}</a>
<article class="post">
    <header class="post-header">
        <h1>${esc(meta.titulo || 'Sem título')}</h1>
        <div class="post-meta"><span class="post-date">${esc(meta.data)}</span>${badge}${emBreve}<span class="leitura">${WS.Post.leitura(corpo)} min de leitura</span>${htmlTags(meta.tags)}</div>
    </header>
${md.parse(corpo)}
</article>`;
    }

    /**
     * Página completa. <base> aponta para o site publicado: links do menu e das tags abrem
     * o blog real numa aba nova. As imagens do post são trocadas por URLs locais depois.
     */
    function pagina(css) {
        return `<!DOCTYPE html>
<html lang="pt-br">
<head>
<meta charset="UTF-8">
<base href="https://tiltas.me/" target="_blank">
<style>${css}</style>
<style>.ws-campo { background: rgba(178, 134, 253, 0.18); outline: 1px dashed var(--accent-purple); }
.ws-faltando { outline: 2px dashed var(--accent-red); }</style>
</head>
<body>
${cabecalho(null)}
<main></main>
<footer>
    <p>© ${new Date().getFullYear()} ${AUTOR}.</p>
</footer>
</body>
</html>`;
    }

    class Preview {
        constructor(iframe) {
            this.iframe = iframe;
            this.css = null;
            this.pronto = null;
        }

        /** Recria o documento do iframe (ao trocar o CSS). */
        definirCss(css) {
            if (css === this.css) return;
            this.css = css;
            this.pronto = new Promise((resolve) => {
                this.iframe.addEventListener('load', resolve, { once: true });
            });
            this.iframe.srcdoc = pagina(css);
        }

        /** Atualiza só o <main>, preservando a rolagem. urls: Map nome da imagem -> object URL. */
        async atualizar(doc, urls) {
            await this.pronto;
            const d = this.iframe.contentDocument;
            if (!d || !d.querySelector('main')) return;
            d.title = `${doc.meta.titulo || 'Sem título'} | ${AUTOR}`;
            for (const a of d.querySelectorAll('.site-nav a')) {
                if (a.getAttribute('href') === `/${doc.secao}/`) a.setAttribute('aria-current', 'page');
                else a.removeAttribute('aria-current');
            }
            const main = d.querySelector('main');
            main.innerHTML = principal(doc);
            for (const img of main.querySelectorAll('img')) {
                const nome = decodeURIComponent(img.getAttribute('src') || '');
                if (urls.has(nome)) img.src = urls.get(nome);
                else if (!/^[a-z]+:|^\//i.test(nome)) img.classList.add('ws-faltando');
            }
            marcarCampos(d, main);
        }

        rolarPara(fracao) {
            const el = this.iframe.contentDocument && this.iframe.contentDocument.scrollingElement;
            if (el) el.scrollTop = fracao * (el.scrollHeight - el.clientHeight);
        }
    }

    /** Destaca os ⟦campos⟧ ainda não preenchidos dentro do preview. */
    function marcarCampos(d, raiz) {
        const andador = d.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
        const alvos = [];
        while (andador.nextNode()) if (andador.currentNode.nodeValue.includes('⟦')) alvos.push(andador.currentNode);
        for (const no of alvos) {
            const frag = d.createDocumentFragment();
            let resto = no.nodeValue;
            let m;
            while ((m = /⟦[^⟧]*⟧/.exec(resto))) {
                frag.append(resto.slice(0, m.index));
                const span = d.createElement('span');
                span.className = 'ws-campo';
                span.textContent = m[0];
                frag.append(span);
                resto = resto.slice(m.index + m[0].length);
            }
            frag.append(resto);
            no.replaceWith(frag);
        }
    }

    WS.Render = { Preview, principal, markdown: (texto) => md.parse(texto) };
})();
