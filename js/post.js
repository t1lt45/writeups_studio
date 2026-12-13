/* Modelo do post: espelha as regras do builder.py do blog (cabeçalho, slug, tags, leitura). */
(() => {
    const WS = window.WS || (window.WS = {});

    const SECOES = {
        achados: { titulo: 'Achados', tipos: ['vulnerabilidade', 'ameaça'] },
        pesquisas: { titulo: 'Pesquisas & Estudos', tipos: null },
    };
    const PALAVRAS_POR_MINUTO = 200;
    const IMAGEM = /\.(png|jpe?g|gif|webp|svg)$/i;
    const CAMPO = /⟦[^⟧\n]*⟧/g;
    const CHAVES = ['titulo', 'data', 'resumo', 'tags', 'tipo', 'rascunho', 'spoiler'];
    const SIM = (valor) => ['sim', 'true', '1'].includes((valor || '').toLowerCase());

    function slugify(texto) {
        return (texto || '').normalize('NFKD').replace(/[^\x00-\x7f]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }

    function hoje() {
        const d = new Date();
        const p = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }

    function dataValida(texto) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto || '');
        if (!m) return false;
        const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
        return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
    }

    /** Separa por vírgula, remove vazias e duplicadas (pelo slug), como o builder. */
    function lerTags(texto) {
        const tags = [];
        const vistos = new Set();
        for (const bruto of (texto || '').split(',')) {
            const t = bruto.trim();
            if (t && !vistos.has(slugify(t))) {
                vistos.add(slugify(t));
                tags.push(t);
            }
        }
        return tags;
    }

    function tipoCanonico(secao, valor) {
        const tipos = SECOES[secao] && SECOES[secao].tipos;
        if (!tipos) return null;
        return tipos.find((t) => slugify(t) === slugify(valor)) || null;
    }

    function umaLinha(texto) {
        return (texto || '').replace(/\s*[\r\n]+\s*/g, ' ').trim();
    }

    /** index.md -> { meta, extras, corpo, eol }. Lança erro se faltar o cabeçalho, como o builder. */
    function ler(texto, secao) {
        const eol = texto.includes('\r\n') ? '\r\n' : '\n';
        texto = texto.replace(/\r\n?/g, '\n');
        const m = /^---\n([\s\S]*?)\n---\n/.exec(texto);
        if (!m) throw new Error('falta o cabeçalho entre "---".');
        const bruto = {};
        const extras = [];
        for (const linha of m[1].split('\n')) {
            const i = linha.indexOf(':');
            if (i < 0) continue;
            const chave = linha.slice(0, i).trim().toLowerCase();
            const valor = linha.slice(i + 1).trim();
            if (CHAVES.includes(chave)) bruto[chave] = valor;
            else extras.push([chave, valor]);
        }
        return {
            meta: {
                titulo: bruto.titulo || '',
                data: bruto.data || '',
                resumo: bruto.resumo || '',
                tags: lerTags(bruto.tags),
                tipo: tipoCanonico(secao, bruto.tipo) || (bruto.tipo || null),
                rascunho: SIM(bruto.rascunho),
                spoiler: SIM(bruto.spoiler),
            },
            extras,
            corpo: texto.slice(m[0].length).replace(/^(?:[ \t]*\n)+/, ''),
            eol,
        };
    }

    /** doc -> conteúdo do index.md, no mesmo formato dos posts existentes (mantém o fim de linha do arquivo original). */
    function escrever(doc) {
        const { meta } = doc;
        const linhas = ['---', `titulo: ${umaLinha(meta.titulo)}`, `data: ${meta.data}`];
        if (umaLinha(meta.resumo)) linhas.push(`resumo: ${umaLinha(meta.resumo)}`);
        if (meta.tags.length) linhas.push(`tags: ${meta.tags.map(umaLinha).join(', ')}`);
        if (SECOES[doc.secao].tipos) linhas.push(`tipo: ${meta.tipo || ''}`);
        if (meta.rascunho) linhas.push('rascunho: sim');
        if (meta.spoiler) linhas.push('spoiler: sim');
        for (const [chave, valor] of doc.extras || []) linhas.push(`${chave}: ${valor}`);
        linhas.push('---', '');
        const corpo = doc.corpo.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').replace(/\s*$/, '\n');
        return `${linhas.join('\n')}\n${corpo}`.replace(/\n/g, doc.eol || '\n');
    }

    /** Python round() arredonda .5 para o par; o builder usa isso no tempo de leitura. */
    function arredondarPar(x) {
        const piso = Math.floor(x);
        const resto = x - piso;
        if (resto > 0.5) return piso + 1;
        if (resto < 0.5) return piso;
        return piso % 2 === 0 ? piso : piso + 1;
    }

    function palavras(corpo) {
        return (corpo.match(/[\p{L}\p{N}\p{M}_]+/gu) || []).length;
    }

    function leitura(corpo) {
        return Math.max(1, arredondarPar(palavras(corpo) / PALAVRAS_POR_MINUTO));
    }

    /**
     * O Python-Markdown (usado pelo builder) só reconhece lista ou tabela logo após um parágrafo
     * se houver linha em branco antes; o preview aceitaria sem. Insere a linha em branco que falta,
     * fora de blocos de código, para o post sair igual nos dois.
     */
    function normalizar(corpo) {
        const linhas = corpo.replace(/\r\n?/g, '\n').split('\n');
        const saida = [];
        const ehLista = (l) => /^ {0,3}(?:[-*+]|\d+\.)[ \t]+\S/.test(l);
        const ehTabela = (l) => /^ {0,3}\|/.test(l);
        let cerca = null;
        for (const linha of linhas) {
            const abre = /^ {0,3}(`{3,}|~{3,})/.exec(linha);
            if (cerca) {
                if (abre && abre[1][0] === cerca[0] && abre[1].length >= cerca.length && !linha.trim().slice(abre[1].length)) cerca = null;
                saida.push(linha);
                continue;
            }
            if (abre) {
                cerca = abre[1];
                saida.push(linha);
                continue;
            }
            const anterior = saida.length ? saida[saida.length - 1] : '';
            const paragrafo = anterior.trim() !== '' && !/^\s/.test(anterior) && !/^ {0,3}#/.test(anterior);
            if ((ehLista(linha) && paragrafo && !ehLista(anterior)) || (ehTabela(linha) && paragrafo && !ehTabela(anterior))) {
                saida.push('');
            }
            saida.push(linha);
        }
        return saida.join('\n');
    }

    /** Texto fora de blocos e trechos de código (para checagens que não devem olhar o código). */
    function semCodigo(corpo) {
        return corpo.replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1[^\S\n]*$/gm, '').replace(/`+[^`\n]*`+/g, '');
    }

    function imagensReferenciadas(corpo) {
        const nomes = new Set();
        const re = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|<img[^>]+src=["']([^"']+)["']/gi;
        for (const m of semCodigo(corpo).matchAll(re)) {
            const nome = decodeURIComponent(m[1] || m[2]);
            if (!/^[a-z]+:|^\//i.test(nome)) nomes.add(nome);
        }
        return nomes;
    }

    /** Erros impedem salvar (o builder recusaria o post); avisos só alertam. */
    function verificar(doc) {
        const erros = [];
        const avisos = [];
        const { meta } = doc;
        if (!umaLinha(meta.titulo)) erros.push('Título vazio.');
        if (!dataValida(meta.data)) erros.push(`Data "${meta.data}" fora do formato AAAA-MM-DD.`);
        if (!doc.slug) erros.push('Endereço (slug) vazio.');
        const tipos = SECOES[doc.secao].tipos;
        if (tipos && !tipos.includes(meta.tipo)) erros.push(`Em ${doc.secao}, o tipo deve ser ${tipos.join(' ou ')}.`);
        if (!umaLinha(meta.resumo)) avisos.push('Resumo vazio: as listagens do blog ficam sem descrição.');
        if (!meta.tags.length) avisos.push('Sem tags: o post não aparece em /tags/ nem nos "Relacionados".');
        const campos = doc.corpo.match(CAMPO) || [];
        if (campos.length) avisos.push(`${campos.length} campo(s) do modelo ainda não preenchido(s) (⟦…⟧). Use F2 para ir ao próximo.`);
        const usadas = imagensReferenciadas(doc.corpo);
        for (const nome of usadas) if (!doc.imagens.has(nome)) avisos.push(`Imagem citada no texto, mas ausente: ${nome}`);
        for (const nome of doc.imagens.keys()) if (!usadas.has(nome)) avisos.push(`Imagem anexada e não usada no texto: ${nome}`);
        const ips = WS.Ioc.ipsPublicosExpostos(semCodigo(doc.corpo));
        if (ips.length) avisos.push(`IP sem defang no texto (fora de código): ${ips.join(', ')}. Selecione e use "Defang".`);
        if (meta.rascunho) avisos.push('Marcado como rascunho: o builder não vai publicar este post.');
        else if (meta.spoiler) avisos.push('Marcado como spoiler: o blog mostra só o resumo e os títulos das seções (h2), com o selo "em breve".');
        return { erros, avisos };
    }

    WS.Post = {
        SECOES, IMAGEM, CAMPO, slugify, hoje, dataValida, lerTags, tipoCanonico,
        ler, escrever, palavras, leitura, normalizar, imagensReferenciadas, verificar,
    };
})();
