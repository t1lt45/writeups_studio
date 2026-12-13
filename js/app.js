/* Writeup Studio: liga editor, preview, rascunhos locais e a pasta do blog. */
(() => {
    const WS = window.WS;
    const { Post, Ioc, Store, Blog, Zip, Render, Editor, MODELOS } = WS;

    const $ = (sel) => document.querySelector(sel);

    /** Cria elemento: el('button', { class: 'x', onclick }, 'texto', filho...). Texto sempre como textContent. */
    function el(tag, attrs = {}, ...filhos) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
            if (v === false || v == null) continue;
            if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else if (k === 'class') e.className = v;
            else e.setAttribute(k, v === true ? '' : v);
        }
        e.append(...filhos.filter((f) => f != null && f !== false));
        return e;
    }

    function novoId() {
        return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    }

    function hora(ts = Date.now()) {
        return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }

    function extensao(arquivo) {
        const porTipo = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
        const m = /\.([a-z0-9]+)$/i.exec(arquivo.name || '');
        return (m && m[1].toLowerCase()) || porTipo[arquivo.type] || 'png';
    }

    function debounce(fn, ms) {
        let t;
        return (...a) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...a), ms);
        };
    }

    class App {
        constructor() {
            this.doc = null;
            this.docs = [];
            this.blog = null;
            this.postsBlog = [];
            this.urls = new Map();
            this.form = $('#meta');
            this.preview = new Render.Preview($('#preview'));
            this.editor = new Editor($('#editor'), {
                aoMudar: () => this.corpoMudou(),
                aoReceberImagem: (arq) => this.adicionarImagem(arq),
            });
            this.renderizar = debounce(() => {
                this.atualizarPreview();
                this.atualizarStatus();
            }, 150);
            this.autosalvar = debounce(() => this.salvarLocal(), 600);
        }

        async iniciar() {
            this.preview.definirCss(WS.BLOG_CSS);
            this.ligarEventos();
            if (!Blog.suportado()) {
                $('#btn-pasta').disabled = true;
                $('#btn-pasta').title = 'Este navegador não permite gravar em pastas. Use Chrome, Edge ou Brave; aqui, use "exportar .zip".';
                $('#btn-salvar').disabled = true;
                $('#pasta-status').textContent = 'blog: navegador sem acesso a pastas';
            } else {
                await this.restaurarPasta();
            }
            this.docs = await Store.listarDocs();
            const ultimo = await Store.lerConfig('ultimo');
            const doc = this.docs.find((d) => d.id === ultimo) || this.docs[0];
            if (doc) this.carregar(doc);
            else await this.novo();
            this.listarLocais();
        }

        // ---------- eventos ----------

        ligarEventos() {
            $('#btn-novo').addEventListener('click', () => this.novo());
            $('#btn-pasta').addEventListener('click', () => this.conectarPasta());
            $('#btn-salvar').addEventListener('click', () => this.salvarNoBlog());
            $('#btn-zip').addEventListener('click', () => this.exportarZip());
            $('#btn-copiar').addEventListener('click', () => this.copiarMarkdown());
            $('#btn-recarregar').addEventListener('click', () => this.listarBlog());
            $('#btn-imagem').addEventListener('click', () => $('#input-imagem').click());
            $('#input-imagem').addEventListener('change', async (e) => {
                const arquivos = [...e.target.files];
                e.target.value = '';
                if (arquivos.length) await this.editor.receberImagens(arquivos);
            });
            $('#st-checklist').addEventListener('click', () => this.mostrarChecklist());
            this.form.addEventListener('input', (e) => this.metaMudou(e.target));
            this.form.addEventListener('change', (e) => {
                if (e.target.name === 'slug') this.slugFinalizado();
            });
            this.form.addEventListener('submit', (e) => e.preventDefault());
            $('#ferramentas').addEventListener('click', (e) => {
                const b = e.target.closest('[data-acao]');
                if (b) this.acao(b.dataset.acao, b);
            });
            $('#editor').addEventListener('scroll', (e) => {
                const ta = e.target;
                if ($('#split').dataset.modo === 'dividido') this.preview.rolarPara(ta.scrollTop / Math.max(1, ta.scrollHeight - ta.clientHeight));
            });
            document.addEventListener('keydown', (e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    if (Blog.suportado()) this.salvarNoBlog();
                    else this.exportarZip();
                }
            });
        }

        // ---------- pasta do blog ----------

        async restaurarPasta() {
            const raiz = await Store.lerConfig('pasta');
            if (!raiz) return;
            this.blog = new Blog(raiz);
            if (await this.blog.permissao(false)) await this.blogConectado();
            else this.statusPasta(`blog: ${raiz.name} (clique para reconectar)`, 'reconectar');
        }

        async conectarPasta() {
            try {
                if (this.blog && !(await this.blog.permissao(false))) {
                    // Pasta lembrada: o navegador só precisa da permissão de novo.
                    if (await this.blog.permissao(true)) {
                        this.blog = await Blog.validar(this.blog.raiz);
                        await this.blogConectado();
                        return;
                    }
                }
                this.blog = await Blog.escolher();
                await Store.salvarConfig('pasta', this.blog.raiz);
                await this.blogConectado();
                this.toast(`Pasta do blog conectada: ${this.blog.nome}`);
            } catch (e) {
                if (e.name !== 'AbortError') this.toast(e.message, 'erro');
            }
        }

        async blogConectado() {
            this.statusPasta(`blog: ${this.blog.nome}`, 'conectado');
            const css = await this.blog.css();
            if (css) this.preview.definirCss(css);
            await this.listarBlog();
            if (this.doc) this.atualizarPreview();
        }

        statusPasta(texto, estado) {
            const s = $('#pasta-status');
            s.textContent = texto;
            s.dataset.estado = estado;
            $('#btn-pasta').textContent = estado === 'conectado' ? 'trocar pasta' : estado === 'reconectar' ? 'reconectar' : 'conectar pasta do blog';
        }

        async blogPronto(pedir) {
            return this.blog && (await this.blog.permissao(pedir));
        }

        async listarBlog() {
            const alvo = $('#lista-blog');
            if (!(await this.blogPronto(false))) {
                alvo.replaceChildren(el('p', { class: 'dica' }, 'Conecte a pasta do repositório do blog para abrir e salvar posts direto nela.'));
                return;
            }
            this.postsBlog = await this.blog.listar();
            const grupos = [
                ['achados', 'ameaça', 'achados · ameaças', 'ameaca'],
                ['achados', 'vulnerabilidade', 'achados · vulnerabilidades', 'vulnerabilidade'],
                ['pesquisas', null, 'pesquisas & estudos', 'pesquisa'],
            ];
            if (this.postsBlog.some((p) => p.erro)) grupos.push([null, null, 'com erro no cabeçalho', 'erro']);
            const blocos = grupos.map(([secao, tipo, rotulo, classe]) => {
                const posts = this.postsBlog.filter((p) => (secao
                    ? !p.erro && p.secao === secao && (!tipo || p.meta.tipo === tipo)
                    : p.erro));
                return el('div', { class: `grupo grupo-${classe}` },
                    el('h3', {}, rotulo),
                    posts.length
                        ? el('ul', { class: 'lista' }, ...posts.map((p) => el('li', {},
                            el('button', {
                                type: 'button',
                                class: `item${p.erro ? ' item-erro' : ''}`,
                                title: p.erro ? `Erro no cabeçalho: ${p.erro}` : `/${p.secao}/${p.slug}/`,
                                onclick: () => this.abrirDoBlog(p.secao, p.slug),
                            },
                            el('span', { class: 'item-titulo' }, p.meta.titulo || p.slug),
                            el('span', { class: 'item-info' }, [p.meta.data, p.meta.rascunho ? 'rascunho' : null, p.meta.spoiler ? 'spoiler' : null].filter(Boolean).join(' · '))))))
                        : el('p', { class: 'dica' }, 'nenhum post'));
            });
            alvo.replaceChildren(...blocos);
            this.sugerirTags();
        }

        // ---------- documentos ----------

        async novo() {
            const corpo = el('div', { class: 'modelos' }, ...MODELOS.map((m) => el('button', { type: 'submit', value: m.id, class: `modelo modelo-${m.cor}` },
                el('strong', {}, m.nome),
                el('span', { class: 'modelo-secao' }, m.secao === 'achados' ? `achados · ${m.tipo}` : m.id === 'branco' ? 'qualquer seção' : 'pesquisas & estudos'),
                el('span', {}, m.descricao))));
            const escolha = await this.modal({ titulo: 'novo post', corpo, botoes: [{ rotulo: 'cancelar', valor: '' }] });
            // Sem nenhum post aberto, cancelar abre um em branco (o editor precisa de um documento).
            const modelo = MODELOS.find((m) => m.id === escolha) || (!this.doc && MODELOS.find((m) => m.id === 'branco'));
            if (!modelo) return;
            const doc = {
                id: novoId(),
                secao: modelo.secao,
                slug: '',
                slugFixo: false,
                vinculo: null,
                meta: { titulo: '', data: Post.hoje(), resumo: '', tags: [...modelo.tags], tipo: modelo.tipo, rascunho: false, spoiler: false },
                extras: [],
                corpo: modelo.corpo,
                imagens: new Map(),
                pendentes: new Set(),
                removidas: new Set(),
                sujo: true,
                atualizado: Date.now(),
            };
            this.docs.unshift(doc);
            this.carregar(doc);
            await this.salvarLocal();
            this.form.elements.titulo.focus();
        }

        async abrirDoBlog(secao, slug) {
            if (!(await this.blogPronto(true))) return;
            const existente = this.docs.find((d) => d.vinculo && d.vinculo.secao === secao && d.vinculo.slug === slug);
            if (existente && existente.sujo) {
                const r = await this.modal({
                    titulo: 'alterações locais',
                    corpo: el('p', {}, `Você tem alterações neste post que ainda não foram salvas no blog (última: ${hora(existente.atualizado)}).`),
                    botoes: [
                        { rotulo: 'continuar com o rascunho', valor: 'local', classe: 'primario' },
                        { rotulo: 'descartar e recarregar do blog', valor: 'blog', classe: 'perigo' },
                        { rotulo: 'cancelar', valor: '' },
                    ],
                });
                if (r === 'local') { this.carregar(existente); return; }
                if (r !== 'blog') return;
            }
            let lido;
            try {
                const { texto, imagens } = await this.blog.ler(secao, slug);
                lido = { ...Post.ler(texto, secao), imagens };
            } catch (e) {
                this.toast(`Não consegui abrir ${secao}/${slug}: ${e.message}`, 'erro');
                return;
            }
            const doc = {
                id: existente ? existente.id : novoId(),
                secao,
                slug,
                slugFixo: true,
                vinculo: { secao, slug },
                meta: lido.meta,
                extras: lido.extras,
                corpo: lido.corpo,
                eol: lido.eol,
                imagens: lido.imagens,
                pendentes: new Set(),
                removidas: new Set(),
                sujo: false,
                atualizado: Date.now(),
            };
            this.docs = [doc, ...this.docs.filter((d) => d.id !== doc.id)];
            this.carregar(doc);
            await this.salvarLocal();
        }

        carregar(doc) {
            for (const url of this.urls.values()) URL.revokeObjectURL(url);
            this.urls = new Map([...doc.imagens].map(([nome, blob]) => [nome, URL.createObjectURL(blob)]));
            this.doc = doc;
            const f = this.form.elements;
            f.secao.value = doc.secao;
            f.titulo.value = doc.meta.titulo;
            f.slug.value = doc.slug;
            f.data.value = doc.meta.data;
            f.resumo.value = doc.meta.resumo;
            f.tags.value = doc.meta.tags.join(', ');
            f.rascunho.checked = doc.meta.rascunho;
            f.spoiler.checked = doc.meta.spoiler;
            for (const r of this.form.querySelectorAll('input[name="tipo"]')) r.checked = r.value === doc.meta.tipo;
            this.editor.valor = doc.corpo;
            this.atualizarSecao();
            this.listarImagens();
            this.listarLocais();
            this.atualizarPreview();
            this.atualizarStatus();
            this.sugerirTags();
            Store.salvarConfig('ultimo', doc.id);
        }

        marcarSujo() {
            this.doc.sujo = true;
            this.doc.atualizado = Date.now();
            this.autosalvar();
            this.renderizar();
        }

        corpoMudou() {
            this.doc.corpo = this.editor.valor;
            this.marcarSujo();
        }

        metaMudou(campo) {
            const { doc } = this;
            const { meta } = doc;
            switch (campo.name) {
                case 'titulo':
                    meta.titulo = campo.value;
                    if (!doc.slugFixo) {
                        doc.slug = Post.slugify(campo.value);
                        this.form.elements.slug.value = doc.slug;
                    }
                    break;
                case 'slug':
                    doc.slug = Post.slugify(campo.value);
                    doc.slugFixo = Boolean(campo.value.trim());
                    break;
                case 'secao':
                    doc.secao = campo.value;
                    if (!Post.SECOES[doc.secao].tipos) meta.tipo = null;
                    this.atualizarSecao();
                    break;
                case 'tipo': meta.tipo = campo.value; break;
                case 'data': meta.data = campo.value; break;
                case 'resumo': meta.resumo = campo.value; break;
                case 'tags':
                    meta.tags = Post.lerTags(campo.value);
                    this.sugerirTags();
                    break;
                case 'rascunho': meta.rascunho = campo.checked; break;
                case 'spoiler': meta.spoiler = campo.checked; break;
                default: return;
            }
            if (campo.name === 'resumo') this.contarResumo();
            this.marcarSujo();
            this.listarLocais();
        }

        /** Ao sair do campo de endereço: mostra o slug limpo; vazio volta a seguir o título. */
        slugFinalizado() {
            const { doc } = this;
            if (!doc.slugFixo && !doc.vinculo) doc.slug = Post.slugify(doc.meta.titulo);
            this.form.elements.slug.value = doc.slug;
        }

        atualizarSecao() {
            const temTipo = Boolean(Post.SECOES[this.doc.secao].tipos);
            $('#campo-tipo').hidden = !temTipo;
            if (!temTipo) for (const r of this.form.querySelectorAll('input[name="tipo"]')) r.checked = false;
            $('#slug-prefixo').textContent = `/${this.doc.secao}/`;
            this.contarResumo();
        }

        contarResumo() {
            const n = this.doc.meta.resumo.length;
            const c = $('#resumo-contador');
            c.textContent = `${n} caracteres`;
            c.dataset.alerta = n > 200 ? 'sim' : 'nao';
        }

        async salvarLocal() {
            if (!this.doc) return;
            try {
                await Store.salvarDoc(this.doc);
                $('#st-salvo').textContent = `rascunho salvo neste navegador às ${hora()}`;
            } catch (e) {
                $('#st-salvo').textContent = `falha ao salvar rascunho: ${e.message}`;
            }
            this.listarLocais();
        }

        listarLocais() {
            const itens = this.docs.map((d) => el('li', { class: d === this.doc ? 'atual' : '' },
                el('button', { type: 'button', class: 'item', onclick: () => this.trocarPara(d) },
                    el('span', { class: 'item-titulo' }, d.meta.titulo || 'Sem título'),
                    el('span', { class: 'item-info' },
                        el('span', { class: `selo selo-${d.secao === 'achados' ? Post.slugify(d.meta.tipo || 'achados') : 'pesquisa'}` },
                            d.secao === 'achados' ? (d.meta.tipo || 'achados') : 'pesquisa'),
                        d.vinculo ? (d.sujo ? el('span', { class: 'nao-salvo' }, ' ● não salvo no blog') : ' · salvo no blog') : el('span', { class: 'nao-salvo' }, ' ● só local'))),
                el('button', { type: 'button', class: 'mini remover', title: 'Apagar rascunho local', onclick: () => this.apagarLocal(d) }, '×')));
            $('#lista-locais').replaceChildren(...itens);
        }

        trocarPara(doc) {
            if (doc !== this.doc) this.carregar(doc);
        }

        async apagarLocal(doc) {
            const perde = doc.sujo;
            const r = await this.modal({
                titulo: 'apagar rascunho local',
                corpo: el('p', {}, perde
                    ? `"${doc.meta.titulo || 'Sem título'}" tem alterações que não estão no blog. Elas serão perdidas.`
                    : `Remove "${doc.meta.titulo || 'Sem título'}" só deste navegador. O post no blog não é alterado.`),
                botoes: [{ rotulo: 'apagar', valor: 'sim', classe: 'perigo' }, { rotulo: 'cancelar', valor: '' }],
            });
            if (r !== 'sim') return;
            await Store.apagarDoc(doc.id);
            this.docs = this.docs.filter((d) => d !== doc);
            if (doc === this.doc) {
                if (this.docs.length) this.carregar(this.docs[0]);
                else { this.doc = null; await this.novo(); }
            }
            this.listarLocais();
        }

        // ---------- imagens ----------

        nomeLivre(base, ext) {
            let nome = `${base}.${ext}`;
            for (let i = 2; this.doc.imagens.has(nome); i++) nome = `${base}-${i}.${ext}`;
            return nome;
        }

        async adicionarImagem(arquivo) {
            const ext = extensao(arquivo);
            const base = Post.slugify((arquivo.name || '').replace(/\.[^.]+$/, ''));
            let nome;
            if (!base || base === 'image') {
                // Print colado (o navegador chama tudo de image.png): print-01, print-02...
                let n = 1;
                do nome = `print-${String(n++).padStart(2, '0')}.${ext}`; while (this.doc.imagens.has(nome));
            } else {
                nome = this.nomeLivre(base, ext);
            }
            this.doc.imagens.set(nome, arquivo);
            this.doc.pendentes.add(nome);
            this.doc.removidas.delete(nome);
            this.urls.set(nome, URL.createObjectURL(arquivo));
            this.listarImagens();
            this.marcarSujo();
            return nome;
        }

        async removerImagem(nome) {
            const usada = Post.imagensReferenciadas(this.doc.corpo).has(nome);
            const r = await this.modal({
                titulo: 'remover imagem',
                corpo: el('p', {}, usada
                    ? `${nome} ainda aparece no texto. Remover o arquivo deixa a imagem quebrada no post.`
                    : `Remover ${nome} do post?`),
                botoes: [{ rotulo: 'remover', valor: 'sim', classe: 'perigo' }, { rotulo: 'cancelar', valor: '' }],
            });
            if (r !== 'sim') return;
            this.doc.imagens.delete(nome);
            this.doc.pendentes.delete(nome);
            if (this.doc.vinculo) this.doc.removidas.add(nome);
            URL.revokeObjectURL(this.urls.get(nome));
            this.urls.delete(nome);
            this.listarImagens();
            this.marcarSujo();
        }

        async renomearImagem(nome) {
            const ext = nome.split('.').pop();
            const input = el('input', { name: 'nome', value: nome.replace(/\.[^.]+$/, ''), required: true });
            const r = await this.modal({
                titulo: 'renomear imagem',
                corpo: el('label', { class: 'campo-modal' }, `novo nome (.${ext})`, input),
                botoes: [{ rotulo: 'renomear', valor: 'sim', classe: 'primario' }, { rotulo: 'cancelar', valor: '' }],
                foco: input,
            });
            const base = Post.slugify(input.value);
            if (r !== 'sim' || !base) return;
            const novo = `${base}.${ext}`;
            if (novo === nome) return;
            if (this.doc.imagens.has(novo)) { this.toast(`Já existe ${novo}.`, 'erro'); return; }
            const { doc } = this;
            doc.imagens = new Map([...doc.imagens].map(([n, b]) => [n === nome ? novo : n, b]));
            doc.pendentes.delete(nome);
            doc.pendentes.add(novo);
            if (doc.vinculo) doc.removidas.add(nome);
            doc.removidas.delete(novo);
            this.urls.set(novo, this.urls.get(nome));
            this.urls.delete(nome);
            const esc = nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const texto = doc.corpo.replace(new RegExp(`(\\]\\(\\s*<?)${esc}(?=[>\\s)])|(src=["'])${esc}(?=["'])`, 'g'),
                (_, a, b) => `${a || b}${novo}`);
            if (texto !== doc.corpo) this.editor.substituir(0, doc.corpo.length, texto, 0, 0);
            this.listarImagens();
            this.marcarSujo();
        }

        listarImagens() {
            const usadas = Post.imagensReferenciadas(this.doc.corpo);
            const itens = [...this.doc.imagens.keys()].map((nome) => el('li', {},
                el('img', { src: this.urls.get(nome), alt: '', loading: 'lazy' }),
                el('div', { class: 'imagem-info' },
                    el('span', { class: 'imagem-nome', title: nome }, nome),
                    usadas.has(nome) ? null : el('span', { class: 'nao-salvo' }, 'não usada'),
                    el('div', { class: 'imagem-acoes' },
                        el('button', { type: 'button', class: 'mini', onclick: () => this.editor.inserirBloco(`![⟦descreva o print⟧](${nome})`, 2, 20) }, 'inserir'),
                        el('button', { type: 'button', class: 'mini', onclick: () => this.renomearImagem(nome) }, 'renomear'),
                        el('button', { type: 'button', class: 'mini perigo', onclick: () => this.removerImagem(nome) }, 'remover')))));
            $('#lista-imagens').replaceChildren(...(itens.length ? itens
                : [el('li', { class: 'dica' }, 'Cole um print no editor (Ctrl+V) ou arraste uma imagem.')]));
        }

        sugerirTags() {
            const contagem = new Map();
            const fontes = this.postsBlog.length ? this.postsBlog.map((p) => p.meta.tags) : this.docs.map((d) => d.meta.tags);
            for (const tags of fontes) {
                for (const t of tags || []) {
                    const s = Post.slugify(t);
                    const atual = contagem.get(s) || { nome: t, n: 0 };
                    atual.n++;
                    contagem.set(s, atual);
                }
            }
            const minhas = new Set((this.doc ? this.doc.meta.tags : []).map(Post.slugify));
            const chips = [...contagem.entries()].filter(([s]) => !minhas.has(s)).sort((a, b) => b[1].n - a[1].n)
                .map(([, { nome, n }]) => el('button', {
                    type: 'button', class: 'chip', title: `${n} post(s) com essa tag`,
                    onclick: () => {
                        const campo = this.form.elements.tags;
                        campo.value = [...this.doc.meta.tags, nome].join(', ');
                        this.metaMudou(campo);
                        this.sugerirTags();
                    },
                }, `#${nome}`));
            $('#tags-sugeridas').replaceChildren(...chips);
        }

        // ---------- preview e status ----------

        atualizarPreview() {
            if (this.doc) this.preview.atualizar(this.doc, this.urls);
            this.listarImagensSeMudou();
        }

        /** "não usada" na lista de imagens depende do texto; só redesenha se mudou. */
        listarImagensSeMudou() {
            const chave = [...Post.imagensReferenciadas(this.doc.corpo)].join('|');
            if (chave !== this.ultimasUsadas) {
                this.ultimasUsadas = chave;
                this.listarImagens();
            }
        }

        atualizarStatus() {
            const { doc } = this;
            const n = Post.palavras(doc.corpo);
            $('#st-palavras').textContent = `${n} palavras`;
            $('#st-leitura').textContent = `${Post.leitura(doc.corpo)} min de leitura`;
            $('#st-blog').textContent = !doc.vinculo ? 'ainda não está no blog'
                : doc.sujo ? `alterado · /${doc.vinculo.secao}/${doc.vinculo.slug}/` : `igual ao blog · /${doc.vinculo.secao}/${doc.vinculo.slug}/`;
            const { erros, avisos } = Post.verificar(doc);
            const b = $('#st-checklist');
            b.dataset.estado = erros.length ? 'erro' : avisos.length ? 'aviso' : 'ok';
            b.textContent = erros.length || avisos.length
                ? [erros.length && `${erros.length} erro(s)`, avisos.length && `${avisos.length} aviso(s)`].filter(Boolean).join(' · ')
                : 'pronto para publicar';
        }

        listaChecagem({ erros, avisos }) {
            return el('ul', { class: 'checagem' },
                ...erros.map((m) => el('li', { class: 'erro' }, m)),
                ...avisos.map((m) => el('li', { class: 'aviso' }, m)),
                !erros.length && !avisos.length ? el('li', { class: 'ok' }, 'Tudo certo: cabeçalho completo, imagens no lugar e IoCs com defang.') : null);
        }

        async mostrarChecklist() {
            await this.modal({ titulo: 'checklist de publicação', corpo: this.listaChecagem(Post.verificar(this.doc)), botoes: [{ rotulo: 'ok', valor: 'ok', classe: 'primario' }] });
        }

        // ---------- salvar / exportar ----------

        /** Aplica a correção de linhas em branco (Python-Markdown) no texto antes de gravar. */
        normalizarTexto() {
            const novo = Post.normalizar(this.doc.corpo);
            if (novo !== this.doc.corpo) this.editor.substituir(0, this.doc.corpo.length, novo, 0, 0);
        }

        /** Erros bloqueiam; avisos pedem confirmação. Retorna true se pode seguir. */
        async conferir(acao) {
            this.normalizarTexto();
            const resultado = Post.verificar(this.doc);
            if (resultado.erros.length) {
                await this.modal({ titulo: `não dá para ${acao} ainda`, corpo: this.listaChecagem(resultado), botoes: [{ rotulo: 'voltar e corrigir', valor: 'ok', classe: 'primario' }] });
                return false;
            }
            if (!resultado.avisos.length) return true;
            const r = await this.modal({
                titulo: `${acao} com avisos?`,
                corpo: this.listaChecagem(resultado),
                botoes: [{ rotulo: `${acao} mesmo assim`, valor: 'sim', classe: 'primario' }, { rotulo: 'voltar', valor: '' }],
            });
            return r === 'sim';
        }

        async salvarNoBlog() {
            if (!Blog.suportado()) { this.toast('Este navegador não grava em pastas. Use "exportar .zip".', 'erro'); return; }
            if (!this.blog || !(await this.blog.permissao(false))) await this.conectarPasta();
            if (!(await this.blogPronto(true))) return;
            if (!(await this.conferir('salvar'))) return;

            const { doc } = this;
            const destino = { secao: doc.secao, slug: doc.slug };
            const anterior = doc.vinculo;
            const mudou = !anterior || anterior.secao !== destino.secao || anterior.slug !== destino.slug;
            if (mudou && (await this.blog.existe(destino.secao, destino.slug))) {
                const r = await this.modal({
                    titulo: 'endereço já existe',
                    corpo: el('p', {}, `Já existe um post em /${destino.secao}/${destino.slug}/. Salvar por cima substitui o index.md dele.`),
                    botoes: [{ rotulo: 'substituir', valor: 'sim', classe: 'perigo' }, { rotulo: 'cancelar', valor: '' }],
                });
                if (r !== 'sim') return;
            }
            if (anterior && mudou) {
                const r = await this.modal({
                    titulo: 'mudar o endereço do post',
                    corpo: el('p', {}, `O post vai sair de /${anterior.secao}/${anterior.slug}/ para /${destino.secao}/${destino.slug}/. A pasta antiga será apagada e links antigos para ela vão parar de funcionar.`),
                    botoes: [{ rotulo: 'mudar endereço', valor: 'sim', classe: 'perigo' }, { rotulo: 'cancelar', valor: '' }],
                });
                if (r !== 'sim') return;
            }
            try {
                await this.blog.salvar({
                    ...destino,
                    markdown: Post.escrever(doc),
                    // Pasta nova recebe todas as imagens; na mesma pasta, só as novas/renomeadas.
                    imagens: mudou ? doc.imagens : new Map([...doc.pendentes].filter((n) => doc.imagens.has(n)).map((n) => [n, doc.imagens.get(n)])),
                    removidas: mudou ? [] : [...doc.removidas],
                    anterior: mudou ? anterior : null,
                });
            } catch (e) {
                this.toast(`Falha ao gravar no blog: ${e.message}`, 'erro');
                return;
            }
            doc.vinculo = destino;
            doc.slugFixo = true;
            doc.sujo = false;
            doc.pendentes.clear();
            doc.removidas.clear();
            await this.salvarLocal();
            this.atualizarStatus();
            await this.listarBlog();
            this.toast(`Salvo em ${destino.secao}/${destino.slug}/index.md. Rode o builder.py no blog para gerar o HTML.`);
        }

        async exportarZip() {
            if (!(await this.conferir('exportar'))) return;
            const { doc } = this;
            const arquivos = [{ nome: `${doc.slug}/index.md`, dados: Post.escrever(doc) },
                ...[...doc.imagens].map(([nome, blob]) => ({ nome: `${doc.slug}/${nome}`, dados: blob }))];
            const zip = await Zip.criar(arquivos);
            const a = el('a', { href: URL.createObjectURL(zip), download: `${doc.slug}.zip` });
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            this.toast(`Extraia ${doc.slug}.zip dentro da pasta ${doc.secao}/ do blog e rode o builder.py.`);
        }

        async copiarMarkdown() {
            this.normalizarTexto();
            try {
                await navigator.clipboard.writeText(Post.escrever(this.doc));
                this.toast('Markdown (com cabeçalho) copiado.');
            } catch (e) {
                this.toast(`Não consegui copiar: ${e.message}`, 'erro');
            }
        }

        // ---------- barra de ferramentas ----------

        acao(nome, botao) {
            const ed = this.editor;
            switch (nome) {
                case 'h2': ed.titulo(2); break;
                case 'h3': ed.titulo(3); break;
                case 'h4': ed.titulo(4); break;
                case 'negrito': ed.envolver('**'); break;
                case 'italico': ed.envolver('*'); break;
                case 'codigo': ed.envolver('`', '`', 'código'); break;
                case 'bloco': {
                    const lang = $('#sel-linguagem').value;
                    const sel = ed.selecao || '⟦cole o código⟧';
                    const abre = `\`\`\`${lang}\n`;
                    ed.inserirBloco(`${abre}${sel}\n\`\`\``, abre.length, abre.length + sel.length);
                    break;
                }
                case 'link': ed.link(); break;
                case 'imagem': $('#input-imagem').click(); break;
                case 'tabela': ed.inserirBloco('| ⟦coluna⟧ | ⟦coluna⟧ |\n|---|---|\n| ⟦valor⟧ | ⟦valor⟧ |', 2, 10); break;
                case 'lista': ed.prefixar(() => '- '); break;
                case 'numerada': ed.prefixar((n) => `${n}. `); break;
                case 'citacao': ed.prefixar(() => '> '); break;
                case 'separador': ed.inserirBloco('---', 3); break;
                case 'defang':
                case 'refang': {
                    const sel = ed.selecao;
                    if (!sel) { this.toast('Selecione o texto com IPs, domínios ou URLs.', 'erro'); break; }
                    const novo = nome === 'defang' ? Ioc.defang(sel) : Ioc.refang(sel);
                    ed.inserir(novo, 0, novo.length);
                    break;
                }
                case 'ip': this.decodificarIp(); break;
                case 'iocs': this.extrairIocs(); break;
                case 'campo': if (!ed.proximoCampo()) this.toast('Nenhum campo ⟦…⟧ restante.'); break;
                case 'modo':
                    $('#split').dataset.modo = botao.dataset.modo;
                    for (const b of document.querySelectorAll('[data-acao="modo"]')) b.setAttribute('aria-pressed', String(b === botao));
                    break;
                default:
            }
        }

        async decodificarIp() {
            const entrada = el('input', { name: 'ip', value: this.editor.selecao.trim(), placeholder: '1566454806, 0x5D5E3416, 0135.0136.064.026...' });
            const saida = el('output', { class: 'ip-saida' });
            const atualizar = () => {
                const ip = Ioc.decodificarIp(entrada.value);
                saida.textContent = ip ? `${ip}   (defang: ${Ioc.defang(ip)})` : 'não é um IPv4 válido';
                saida.dataset.ok = ip ? 'sim' : 'nao';
            };
            entrada.addEventListener('input', atualizar);
            atualizar();
            const r = await this.modal({
                titulo: 'decodificar IP ofuscado',
                corpo: el('div', {}, el('label', { class: 'campo-modal' }, 'IP em decimal, hex ou octal', entrada), saida,
                    el('p', { class: 'dica' }, '"Inserir" substitui o texto selecionado no editor.')),
                botoes: [
                    { rotulo: 'inserir com defang', valor: 'defang', classe: 'primario' },
                    { rotulo: 'inserir', valor: 'puro' },
                    { rotulo: 'cancelar', valor: '' },
                ],
                foco: entrada,
            });
            const ip = Ioc.decodificarIp(entrada.value);
            if (!r || !ip) return;
            const texto = r === 'defang' ? Ioc.defang(ip) : ip;
            this.editor.inserir(texto, 0, texto.length);
        }

        async extrairIocs() {
            const fonte = this.editor.selecao || this.doc.corpo;
            const itens = Ioc.extrair(fonte);
            if (!itens.length) { this.toast('Nenhum IoC encontrado (IP, URL, domínio, e-mail, hash, caminho de arquivo).'); return; }
            const caixas = itens.map((it, i) => el('label', { class: 'ioc' },
                el('input', { type: 'checkbox', name: `ioc-${i}`, checked: it.tipo !== 'dominio' }),
                el('span', { class: 'ioc-tipo' }, Ioc.ROTULOS[it.tipo]),
                el('code', {}, it.valor)));
            const r = await this.modal({
                titulo: 'extrair IoCs',
                corpo: el('div', {},
                    el('p', { class: 'dica' }, this.editor.selecao ? 'Encontrados no trecho selecionado.' : 'Encontrados no texto todo. Domínios vêm desmarcados (muitos são falsos positivos).'),
                    el('div', { class: 'iocs' }, ...caixas)),
                botoes: [{ rotulo: 'inserir tabela no cursor', valor: 'sim', classe: 'primario' }, { rotulo: 'cancelar', valor: '' }],
            });
            if (r !== 'sim') return;
            const escolhidos = itens.filter((_, i) => caixas[i].querySelector('input').checked);
            if (!escolhidos.length) return;
            const ta = $('#editor');
            ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd);
            this.editor.inserirBloco(Ioc.tabela(escolhidos));
        }

        // ---------- modal e toast ----------

        /**
         * Abre o <dialog>; resolve com o value do botão clicado ('' = cancelado/Esc).
         * Resolve no submit/cancel (síncronos), não no evento "close", que o Chrome pode atrasar.
         */
        modal({ titulo, corpo, botoes, foco }) {
            const dlg = $('#modal');
            const form = dlg.querySelector('form');
            $('#modal-titulo').textContent = titulo;
            $('#modal-corpo').replaceChildren(corpo);
            $('#modal-botoes').replaceChildren(...botoes.map((b) => el('button', { value: b.valor, class: b.classe || '' }, b.rotulo)));
            return new Promise((resolve) => {
                const fim = (valor) => {
                    form.removeEventListener('submit', aoEnviar);
                    dlg.removeEventListener('cancel', aoCancelar);
                    dlg.close(valor);
                    resolve(valor);
                };
                // Enter num campo envia pelo primeiro botão (o principal).
                const aoEnviar = (e) => {
                    e.preventDefault();
                    fim(e.submitter ? e.submitter.value : '');
                };
                const aoCancelar = (e) => {
                    e.preventDefault();
                    fim('');
                };
                form.addEventListener('submit', aoEnviar);
                dlg.addEventListener('cancel', aoCancelar);
                dlg.showModal();
                if (foco) foco.focus();
            });
        }

        toast(msg, tipo = 'info') {
            const t = $('#toast');
            t.textContent = msg;
            t.dataset.tipo = tipo;
            t.classList.add('visivel');
            clearTimeout(this.tempoToast);
            this.tempoToast = setTimeout(() => t.classList.remove('visivel'), tipo === 'erro' ? 7000 : 5000);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        WS.app = new App();
        WS.app.iniciar().catch((e) => {
            console.error(e);
            WS.app.toast(`Erro ao iniciar: ${e.message}`, 'erro');
        });
    });
})();
