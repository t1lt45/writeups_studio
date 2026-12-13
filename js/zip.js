/* ZIP sem compressão (método "store"): basta para exportar index.md + imagens sem dependências. */
(() => {
    const WS = window.WS || (window.WS = {});

    const TABELA = new Uint32Array(256).map((_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });

    function crc32(bytes) {
        let c = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) c = TABELA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    }

    function dataDos(d) {
        return {
            hora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
            data: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
        };
    }

    /** arquivos: [{ nome, dados: Blob | string }] -> Blob application/zip */
    async function criar(arquivos) {
        const enc = new TextEncoder();
        const { hora, data } = dataDos(new Date());
        const partes = [];
        const central = [];
        let deslocamento = 0;

        for (const arq of arquivos) {
            const nome = enc.encode(arq.nome);
            const dados = typeof arq.dados === 'string'
                ? enc.encode(arq.dados)
                : new Uint8Array(await arq.dados.arrayBuffer());
            const crc = crc32(dados);

            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint16(6, 0x0800, true); // nomes em UTF-8
            local.setUint16(8, 0, true);
            local.setUint16(10, hora, true);
            local.setUint16(12, data, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, dados.length, true);
            local.setUint32(22, dados.length, true);
            local.setUint16(26, nome.length, true);
            partes.push(local, nome, dados);

            const dir = new DataView(new ArrayBuffer(46));
            dir.setUint32(0, 0x02014b50, true);
            dir.setUint16(4, 20, true);
            dir.setUint16(6, 20, true);
            dir.setUint16(8, 0x0800, true);
            dir.setUint16(12, hora, true);
            dir.setUint16(14, data, true);
            dir.setUint32(16, crc, true);
            dir.setUint32(20, dados.length, true);
            dir.setUint32(24, dados.length, true);
            dir.setUint16(28, nome.length, true);
            dir.setUint32(42, deslocamento, true);
            central.push(dir, nome);

            deslocamento += 30 + nome.length + dados.length;
        }

        const tamanhoCentral = central.reduce((t, p) => t + p.byteLength, 0);
        const fim = new DataView(new ArrayBuffer(22));
        fim.setUint32(0, 0x06054b50, true);
        fim.setUint16(8, arquivos.length, true);
        fim.setUint16(10, arquivos.length, true);
        fim.setUint32(12, tamanhoCentral, true);
        fim.setUint32(16, deslocamento, true);

        return new Blob([...partes, ...central, fim], { type: 'application/zip' });
    }

    WS.Zip = { criar, crc32 };
})();
