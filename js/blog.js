/* Acesso à pasta do repositório do blog (File System Access API: Chrome, Edge, Brave, Opera). */
(() => {
    const WS = window.WS || (window.WS = {});
    const { SECOES, IMAGEM } = WS.Post;

    async function filho(pasta, nome, tipo, criar = false) {
        try {
            return tipo === 'pasta'
                ? await pasta.getDirectoryHandle(nome, { create: criar })
                : await pasta.getFileHandle(nome, { create: criar });
        } catch (e) {
            if (e.name === 'NotFoundError' || e.name === 'TypeMismatchError') return null;
            throw e;
        }
    }

    async function gravar(pasta, nome, conteudo) {
        const arquivo = await pasta.getFileHandle(nome, { create: true });
        const w = await arquivo.createWritable();
        await w.write(conteudo);
        await w.close();
    }

    async function remover(pasta, nome, opcoes) {
        try {
            await pasta.removeEntry(nome, opcoes);
        } catch (e) {
            if (e.name !== 'NotFoundError') throw e;
        }
    }

    class Blog {
        static suportado() {
            return typeof window.showDirectoryPicker === 'function';
        }

        /** Garante que a pasta é o repositório do blog (tem builder.py). */
        static async validar(raiz) {
            if (!(await filho(raiz, 'builder.py', 'arquivo'))) {
                throw new Error(`A pasta "${raiz.name}" não parece ser o repositório do blog: não achei o builder.py.`);
            }
            return new Blog(raiz);
        }

        static async escolher() {
            const raiz = await window.showDirectoryPicker({ id: 'blog', mode: 'readwrite' });
            return Blog.validar(raiz);
        }

        constructor(raiz) {
            this.raiz = raiz;
            this.nome = raiz.name;
        }

        /** true se já pode ler/gravar; com pedir=true abre o pedido de permissão do navegador. */
        async permissao(pedir) {
            const opcoes = { mode: 'readwrite' };
            if ((await this.raiz.queryPermission(opcoes)) === 'granted') return true;
            return pedir && (await this.raiz.requestPermission(opcoes)) === 'granted';
        }

        /** Posts existentes: [{ secao, slug, meta, erro }]. Posts com cabeçalho inválido vêm com erro. */
        async listar() {
            const posts = [];
            for (const secao of Object.keys(SECOES)) {
                const pasta = await filho(this.raiz, secao, 'pasta');
                if (!pasta) continue;
                for await (const [slug, entrada] of pasta.entries()) {
                    if (entrada.kind !== 'directory') continue;
                    const md = await filho(entrada, 'index.md', 'arquivo');
                    if (!md) continue;
                    try {
                        const { meta } = WS.Post.ler(await (await md.getFile()).text(), secao);
                        posts.push({ secao, slug, meta });
                    } catch (e) {
                        posts.push({ secao, slug, meta: { titulo: slug, data: '', tags: [] }, erro: e.message });
                    }
                }
            }
            return posts.sort((a, b) => (b.meta.data || '').localeCompare(a.meta.data || ''));
        }

        async existe(secao, slug) {
            const pasta = await filho(this.raiz, secao, 'pasta');
            return Boolean(pasta && (await filho(pasta, slug, 'pasta')));
        }

        /** Texto do index.md e as imagens da pasta do post. */
        async ler(secao, slug) {
            const pasta = await (await this.raiz.getDirectoryHandle(secao)).getDirectoryHandle(slug);
            const texto = await (await (await pasta.getFileHandle('index.md')).getFile()).text();
            const imagens = new Map();
            for await (const [nome, entrada] of pasta.entries()) {
                if (entrada.kind === 'file' && IMAGEM.test(nome)) imagens.set(nome, await entrada.getFile());
            }
            return { texto, imagens };
        }

        /** CSS atual do blog, para o preview ficar idêntico ao site (inclui mudanças ainda não publicadas). */
        async css() {
            const assets = await filho(this.raiz, 'assets', 'pasta');
            const css = assets && (await filho(assets, 'css', 'pasta'));
            const arquivo = css && (await filho(css, 'style.css', 'arquivo'));
            return arquivo ? (await arquivo.getFile()).text() : null;
        }

        /**
         * Grava <secao>/<slug>/index.md e as imagens.
         * imagens: Map nome -> Blob a gravar; removidas: nomes a apagar da pasta.
         * anterior: { secao, slug } se o post mudou de endereço (a pasta antiga é apagada no fim).
         */
        async salvar({ secao, slug, markdown, imagens, removidas, anterior }) {
            const pastaSecao = await this.raiz.getDirectoryHandle(secao, { create: true });
            const pasta = await pastaSecao.getDirectoryHandle(slug, { create: true });
            for (const [nome, blob] of imagens) await gravar(pasta, nome, blob);
            for (const nome of removidas) await remover(pasta, nome);
            await gravar(pasta, 'index.md', markdown);
            if (anterior && (anterior.secao !== secao || anterior.slug !== slug)) {
                const velha = await filho(this.raiz, anterior.secao, 'pasta');
                if (velha) await remover(velha, anterior.slug, { recursive: true });
            }
        }
    }

    WS.Blog = Blog;
})();
