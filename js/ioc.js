/* IoCs: defang/refang, IPs ofuscados (decimal, hex, octal) e extração para tabela. */
(() => {
    const WS = window.WS || (window.WS = {});

    const OCTETO = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
    const IPV4 = new RegExp(`(?<![\\w.])${OCTETO}(?:\\.${OCTETO}){3}(?![\\w[]|\\.\\d)`, 'g');
    const URL_RE = /\b(?:https?|ftps?):\/\/[^\s<>"'`|\])]+/gi;
    const EMAIL = /\b[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,24}\b/gi;
    const DOMINIO = /(?<![\w@.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?![\w[-])/gi;
    const HASH = /(?<![0-9a-f])(?:[0-9a-f]{64}|[0-9a-f]{40}|[0-9a-f]{32})(?![0-9a-f])/gi;
    const ARQUIVO = /(?:%[a-z_]+%|\b[a-z]:)\\[^\s`'"|<>*?]+/gi;
    // Extensões de arquivo que também parecem TLD e geram falso "domínio" (curandle.txt, S484.ps1...).
    const EXTENSOES = new Set(('txt ps1 psm1 exe dll sys bat cmd vbs vbe js jse hta lnk msi iso img zip rar 7z gz tar ' +
        'doc docx xls xlsx xlsm ppt pptx pdf rtf md html htm css json xml yml yaml log ini cfg conf py sh rb pl php asp ' +
        'aspx jsp png jpg jpeg gif webp svg bmp ico tmp dat bin jar class apk dmg pkg so').split(' '));

    function refang(texto) {
        return texto
            .replace(/h(?:xx|\*\*|XX)p(s?)/g, 'http$1')
            .replace(/\[(?::\/\/|:)\]/g, (m) => m.slice(1, -1))
            .replace(/[[({](?:\.|dot)[\])}]/gi, '.')
            .replace(/[[({](?:@|at)[\])}]/gi, '@');
    }

    /** Defang no estilo dos posts: hxxp e o último ponto do host entre colchetes (93.94.52[.]22). */
    function defangHost(host) {
        if (host.includes('[.]')) return host;
        const i = host.lastIndexOf('.');
        return i < 0 ? host : `${host.slice(0, i)}[.]${host.slice(i + 1)}`;
    }

    function defang(texto) {
        let saida = refang(texto);
        saida = saida.replace(URL_RE, (url) => {
            const m = /^([a-z]+):\/\/([^/?#:]+)(.*)$/i.exec(url);
            if (!m) return url;
            const esquema = m[1].replace(/^http/i, 'hxxp').replace(/^ftp/i, 'fxp');
            return `${esquema}://${defangHost(m[2])}${m[3]}`;
        });
        saida = saida.replace(EMAIL, (e) => {
            const [u, d] = e.split('@');
            return `${u}[@]${defangHost(d)}`;
        });
        // IPs e domínios soltos (fora das URLs/e-mails já tratados, que agora contêm "[.]").
        saida = saida.replace(IPV4, defangHost);
        saida = saida.replace(DOMINIO, (d) => (EXTENSOES.has(d.split('.').pop().toLowerCase()) ? d : defangHost(d)));
        return saida;
    }

    /** Parte numérica como o inet_aton: 0x.. hex, 0.. octal, senão decimal. */
    function numero(parte) {
        if (/^0x[0-9a-f]+$/i.test(parte)) return parseInt(parte, 16);
        if (/^0[0-7]+$/.test(parte)) return parseInt(parte, 8);
        if (/^(?:0|[1-9]\d*)$/.test(parte)) return parseInt(parte, 10);
        return NaN;
    }

    /**
     * Converte IPv4 ofuscado para a forma pontuada: 1566454806, 0x5D5E3416, 0135.0136.064.026,
     * 93.6174358 (formas curtas do inet_aton). Retorna null se não for um IPv4.
     */
    function decodificarIp(texto) {
        const partes = texto.trim().replace(/\[\.\]/g, '.').split('.');
        if (partes.length < 1 || partes.length > 4) return null;
        const nums = partes.map(numero);
        if (nums.some((n) => !Number.isFinite(n))) return null;
        const ultimo = nums.pop();
        if (nums.some((n) => n > 255) || ultimo >= 2 ** (8 * (4 - nums.length))) return null;
        let valor = ultimo;
        nums.forEach((n, i) => { valor += n * 2 ** (8 * (3 - i)); });
        return [24, 16, 8, 0].map((s) => Math.floor(valor / 2 ** s) % 256).join('.');
    }

    function ipPrivado(ip) {
        const [a, b] = ip.split('.').map(Number);
        return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
            (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
    }

    /** IPs públicos escritos sem defang (para o aviso antes de salvar). */
    function ipsPublicosExpostos(texto) {
        return [...new Set((texto.match(IPV4) || []).filter((ip) => !ipPrivado(ip)))];
    }

    const ROTULOS = {
        url: 'URL', ip: 'IP', dominio: 'Domínio', email: 'E-mail', arquivo: 'Arquivo',
        md5: 'Hash MD5', sha1: 'Hash SHA-1', sha256: 'Hash SHA-256',
    };

    /** Encontra IoCs no texto (defanged ou não). Retorna [{ tipo, valor }] sem repetição. */
    function extrair(texto) {
        const limpo = refang(texto);
        const achados = [];
        const vistos = new Set();
        const hostsCobertos = new Set();
        const add = (tipo, valor) => {
            const chave = `${tipo}:${valor.toLowerCase()}`;
            if (!vistos.has(chave)) {
                vistos.add(chave);
                achados.push({ tipo, valor });
            }
        };
        for (const url of limpo.match(URL_RE) || []) {
            const u = url.replace(/[.,;:]+$/, '');
            add('url', u);
            const host = /^[a-z]+:\/\/([^/?#:]+)/i.exec(u);
            if (host) hostsCobertos.add(host[1].toLowerCase());
        }
        for (const ip of limpo.match(IPV4) || []) if (!ipPrivado(ip)) add('ip', ip);
        for (const email of limpo.match(EMAIL) || []) {
            add('email', email);
            hostsCobertos.add(email.split('@')[1].toLowerCase());
        }
        for (const d of limpo.match(DOMINIO) || []) {
            const tld = d.split('.').pop().toLowerCase();
            // camelCase (navigator.clipboard.writeText) é código, não domínio.
            if (!EXTENSOES.has(tld) && !/[a-z][A-Z]/.test(d) && !hostsCobertos.has(d.toLowerCase())) add('dominio', d);
        }
        for (const h of limpo.match(HASH) || []) add({ 32: 'md5', 40: 'sha1', 64: 'sha256' }[h.length], h.toLowerCase());
        for (const a of limpo.match(ARQUIVO) || []) {
            const caminho = a.replace(/[.,;:]+$/, '');
            if (!caminho.endsWith('\\')) add('arquivo', caminho);
        }
        return achados;
    }

    function celula(texto) {
        return texto.replace(/\|/g, '\\|');
    }

    /** Tabela de IoCs no formato do post do ClickFix (valores defanged em `código`). */
    function tabela(itens) {
        const linhas = ['| Tipo | Valor |', '|---|---|'];
        for (const { tipo, valor } of itens) {
            const exibido = ['url', 'ip', 'dominio', 'email'].includes(tipo) ? defang(valor) : valor;
            linhas.push(`| ${ROTULOS[tipo] || tipo} | \`${celula(exibido)}\` |`);
        }
        return linhas.join('\n');
    }

    WS.Ioc = { refang, defang, decodificarIp, ipsPublicosExpostos, extrair, tabela, ROTULOS };
})();
