/* Persistência local (IndexedDB): rascunhos com imagens e a pasta do blog escolhida. */
(() => {
    const WS = window.WS || (window.WS = {});

    const NOME = 'writeup_studio';
    let conexao = null;

    function abrir() {
        if (conexao) return conexao;
        conexao = new Promise((resolve, reject) => {
            const req = indexedDB.open(NOME, 1);
            req.onupgradeneeded = () => {
                req.result.createObjectStore('docs', { keyPath: 'id' });
                req.result.createObjectStore('config');
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        return conexao;
    }

    async function operar(store, modo, fn) {
        const db = await abrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(store, modo);
            const req = fn(tx.objectStore(store));
            tx.oncomplete = () => resolve(req && req.result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    }

    /** Map/Set não são clonáveis de forma útil para busca; vira array no disco. */
    function paraDisco(doc) {
        return {
            ...doc,
            imagens: [...doc.imagens],
            pendentes: [...doc.pendentes],
            removidas: [...doc.removidas],
        };
    }

    function doDisco(reg) {
        return {
            ...reg,
            imagens: new Map(reg.imagens),
            pendentes: new Set(reg.pendentes),
            removidas: new Set(reg.removidas),
        };
    }

    WS.Store = {
        salvarDoc: (doc) => operar('docs', 'readwrite', (s) => s.put(paraDisco(doc))),
        apagarDoc: (id) => operar('docs', 'readwrite', (s) => s.delete(id)),
        async lerDoc(id) {
            const reg = await operar('docs', 'readonly', (s) => s.get(id));
            return reg ? doDisco(reg) : null;
        },
        /** Lista leve para a barra lateral (sem carregar as imagens na UI). */
        async listarDocs() {
            const todos = await operar('docs', 'readonly', (s) => s.getAll());
            return todos.map(doDisco).sort((a, b) => b.atualizado - a.atualizado);
        },
        lerConfig: (chave) => operar('config', 'readonly', (s) => s.get(chave)),
        salvarConfig: (chave, valor) => operar('config', 'readwrite', (s) => s.put(valor, chave)),
    };
})();
