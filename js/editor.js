/* Editor de markdown sobre um <textarea>: atalhos, colar prints, listas e campos ⟦…⟧. */
(() => {
    const WS = window.WS || (window.WS = {});

    const LISTA = /^(\s*)([-*+]|(\d+)\.)(\s+)(.*)$/;

    class Editor {
        /**
         * opcoes.aoMudar(): texto mudou.
         * opcoes.aoReceberImagem(file): Promise<nome do arquivo salvo> (colar/arrastar print).
         */
        constructor(textarea, opcoes) {
            this.ta = textarea;
            this.opcoes = opcoes;
            textarea.addEventListener('input', () => opcoes.aoMudar());
            textarea.addEventListener('keydown', (e) => this.tecla(e));
            textarea.addEventListener('paste', (e) => this.colar(e));
            textarea.addEventListener('dragover', (e) => {
                if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) e.preventDefault();
            });
            textarea.addEventListener('drop', (e) => this.soltar(e));
        }

        get valor() { return this.ta.value; }

        /** Troca o texto inteiro (abrir outro post): zera o desfazer, de propósito. */
        set valor(texto) {
            this.ta.value = texto;
            this.ta.setSelectionRange(0, 0);
            this.ta.scrollTop = 0;
        }

        get selecao() {
            return this.ta.value.slice(this.ta.selectionStart, this.ta.selectionEnd);
        }

        /** Substitui [ini, fim) mantendo o Ctrl+Z do navegador; depois seleciona [selIni, selFim) relativo a ini. */
        substituir(ini, fim, texto, selIni = texto.length, selFim = selIni) {
            const ta = this.ta;
            ta.focus();
            ta.setSelectionRange(ini, fim);
            if (!document.execCommand('insertText', false, texto)) {
                ta.setRangeText(texto, ini, fim, 'end');
                this.opcoes.aoMudar();
            }
            ta.setSelectionRange(ini + selIni, ini + selFim);
        }

        inserir(texto, selIni, selFim) {
            this.substituir(this.ta.selectionStart, this.ta.selectionEnd, texto, selIni, selFim);
        }

        /** **negrito**, *itálico*, `código`... Sem seleção, insere o marcador com um texto de exemplo selecionado. */
        envolver(antes, depois = antes, exemplo = 'texto') {
            const sel = this.selecao || exemplo;
            this.inserir(antes + sel + depois, antes.length, antes.length + sel.length);
        }

        /** Bloco que precisa de linha em branco antes e depois (tabela, código, imagem...). */
        inserirBloco(texto, selIni = 0, selFim = selIni) {
            const v = this.ta.value;
            const ini = this.ta.selectionStart;
            const fim = this.ta.selectionEnd;
            const antes = v.slice(0, ini);
            const prefixo = antes === '' || antes.endsWith('\n\n') ? '' : antes.endsWith('\n') ? '\n' : '\n\n';
            const depois = v.slice(fim);
            const sufixo = depois.startsWith('\n\n') || depois === '' ? '' : depois.startsWith('\n') ? '\n' : '\n\n';
            this.substituir(ini, fim, prefixo + texto + sufixo, prefixo.length + selIni, prefixo.length + selFim);
        }

        /** Aplica fn a cada linha selecionada (títulos, listas, citação). */
        linhas(fn) {
            const v = this.ta.value;
            const ini = v.lastIndexOf('\n', this.ta.selectionStart - 1) + 1;
            let fim = v.indexOf('\n', Math.max(this.ta.selectionEnd - (this.ta.selectionEnd > this.ta.selectionStart ? 1 : 0), ini));
            if (fim < 0) fim = v.length;
            const novo = v.slice(ini, fim).split('\n').map(fn).join('\n');
            this.substituir(ini, fim, novo, 0, novo.length);
        }

        titulo(nivel) {
            const marca = `${'#'.repeat(nivel)} `;
            this.linhas((l) => {
                const sem = l.replace(/^#{1,6}\s+/, '');
                return l.startsWith(marca) ? sem : marca + sem;
            });
        }

        prefixar(fnPrefixo) {
            let n = 0;
            this.linhas((l) => (l.trim() ? fnPrefixo(++n) + l : l));
        }

        /** Seleciona o próximo ⟦campo⟧ a partir do cursor (volta ao início no fim do texto). */
        proximoCampo() {
            const v = this.ta.value;
            const re = /⟦[^⟧\n]*⟧/g;
            re.lastIndex = this.ta.selectionEnd;
            const m = re.exec(v) || ((re.lastIndex = 0), re.exec(v));
            if (!m) return false;
            this.ta.focus();
            this.ta.setSelectionRange(m.index, m.index + m[0].length);
            this.rolarAteCursor();
            return true;
        }

        /** Aproxima a rolagem da linha do cursor (textarea não faz isso sozinho com setSelectionRange). */
        rolarAteCursor() {
            const ta = this.ta;
            const linha = ta.value.slice(0, ta.selectionStart).split('\n').length;
            const altura = parseFloat(getComputedStyle(ta).lineHeight) || 20;
            const alvo = (linha - 1) * altura;
            if (alvo < ta.scrollTop || alvo > ta.scrollTop + ta.clientHeight - altura * 2) ta.scrollTop = alvo - ta.clientHeight / 3;
        }

        tecla(e) {
            const ctrl = e.ctrlKey || e.metaKey;
            if (ctrl && !e.shiftKey && !e.altKey) {
                const k = e.key.toLowerCase();
                if (k === 'b') { e.preventDefault(); this.envolver('**'); return; }
                if (k === 'i') { e.preventDefault(); this.envolver('*'); return; }
                if (k === 'e') { e.preventDefault(); this.envolver('`', '`', 'código'); return; }
                if (k === 'k') { e.preventDefault(); this.link(); return; }
            }
            if (e.key === 'F2') { e.preventDefault(); this.proximoCampo(); return; }
            if (e.key === 'Tab' && !ctrl && !e.altKey) { e.preventDefault(); this.tab(e.shiftKey); return; }
            if (e.key === 'Enter' && !ctrl && !e.shiftKey && !e.altKey && this.ta.selectionStart === this.ta.selectionEnd) {
                this.continuarLista(e);
            }
        }

        /** Tab = 4 espaços (o Python-Markdown exige 4 para lista aninhada); Shift+Tab desfaz. */
        tab(voltar) {
            const multi = this.selecao.includes('\n');
            if (!voltar && !multi) { this.inserir('    '); return; }
            this.linhas((l) => (voltar ? l.replace(/^ {1,4}|^\t/, '') : `    ${l}`));
        }

        continuarLista(e) {
            const v = this.ta.value;
            const pos = this.ta.selectionStart;
            const ini = v.lastIndexOf('\n', pos - 1) + 1;
            const m = LISTA.exec(v.slice(ini, pos));
            if (!m) return;
            e.preventDefault();
            if (!m[5].trim()) {
                // Item vazio + Enter: encerra a lista e deixa a linha em branco que separa o próximo parágrafo.
                this.substituir(ini, pos, '\n');
                return;
            }
            const marca = m[3] ? `${Number(m[3]) + 1}.` : m[2];
            this.inserir(`\n${m[1]}${marca}${m[4]}`);
        }

        link(url = 'https://') {
            const sel = this.selecao || 'texto do link';
            this.inserir(`[${sel}](${url})`, sel.length + 3, sel.length + 3 + url.length);
        }

        async colar(e) {
            const arquivos = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
            if (arquivos.length) {
                e.preventDefault();
                await this.receberImagens(arquivos);
                return;
            }
            const texto = e.clipboardData.getData('text/plain');
            if (this.selecao && !this.selecao.includes('\n') && /^https?:\/\/\S+$/.test(texto.trim())) {
                // Colar URL sobre texto selecionado vira link.
                e.preventDefault();
                const sel = this.selecao;
                this.inserir(`[${sel}](${texto.trim()})`);
            }
        }

        async soltar(e) {
            const arquivos = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
            if (!arquivos.length) return;
            e.preventDefault();
            await this.receberImagens(arquivos);
        }

        async receberImagens(arquivos) {
            const blocos = [];
            for (const arq of arquivos) {
                const nome = await this.opcoes.aoReceberImagem(arq);
                blocos.push(`![⟦descreva o print⟧](${nome})`);
            }
            const texto = blocos.join('\n\n');
            this.inserirBloco(texto, 2, 2 + '⟦descreva o print⟧'.length);
        }
    }

    WS.Editor = Editor;
})();
